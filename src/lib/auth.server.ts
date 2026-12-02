import crypto from "node:crypto";
import process from "node:process";
import pg from "pg";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { getRequest } from "@tanstack/start-server-core";
import { getPool } from "./db.server";

export type AuthRole = "user" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: AuthRole;
  appRole?: "customer" | "business";
}

export interface AdminUserRow extends Omit<AuthUser, "appRole"> {
  createdAt: string;
  updatedAt: string;
  appRole: string;
}

const SESSION_COOKIE = "hunow_session";
const SESSION_DAYS = 30;

let authSchemaReady: Promise<void> | undefined;

async function ensureAuthSchema() {
  if (!authSchemaReady) {
    authSchemaReady = getPool()
      .query(
        `
        create table if not exists users (
          id text primary key,
          email text not null unique,
          name text not null,
          password_hash text not null,
          role text not null default 'user' check (role in ('user', 'admin')),
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        );

        create table if not exists sessions (
          id text primary key,
          user_id text not null references users(id) on delete cascade,
          expires_at timestamptz not null,
          created_at timestamptz not null default now()
        );

        create index if not exists users_email_idx on users (email);
        create index if not exists sessions_user_id_idx on sessions (user_id);
        create index if not exists sessions_expires_at_idx on sessions (expires_at);

        alter table users add column if not exists app_role text not null default 'customer' check (app_role in ('customer', 'business'));
        `,
      )
      .then(() => undefined);
  }
  await authSchemaReady;
}

export async function createAccount(input: { name: string; email: string; password: string }) {
  await ensureAuthSchema();
  const email = normaliseEmail(input.email);
  const { checkRateLimitSet, getClientIp } = await import("./rate-limit.server");
  const request = currentRequestForRateLimit();
  const ip = request ? getClientIp(request) : "unknown";
  const allowed = await checkRateLimitSet([
    { key: `signup:${email}`, max: 3, windowSec: 60 * 60 },
    { key: `signup-ip:${ip}`, max: 12, windowSec: 60 * 60 },
  ]);
  if (!allowed) throw new Error("Too many sign-up attempts. Please wait an hour and try again.");

  // Optionally lock down self-registration to admin emails only
  if (process.env.DISABLE_SELF_REGISTRATION === "true" && !isConfiguredAdmin(email)) {
    throw new Error(
      "Registration is currently invite-only. Contact the site admin to request access.",
    );
  }

  const existing = await getPool().query("select id from users where email = $1", [email]);
  if (existing.rows.length > 0) {
    throw new Error("An account already exists for that email.");
  }

  const count = await getPool().query<{ count: string }>(
    "select count(*)::text as count from users",
  );
  const role: AuthRole =
    Number(count.rows[0]?.count ?? 0) === 0 || isConfiguredAdmin(email) ? "admin" : "user";
  const user: AuthUser = {
    id: crypto.randomUUID(),
    email,
    name: input.name.trim(),
    role,
  };

  try {
    await getPool().query(
      "insert into users (id, email, name, password_hash, role) values ($1, $2, $3, $4, $5)",
      [user.id, user.email, user.name, await hashPassword(input.password), user.role],
    );
  } catch (err: any) {
    if (err.code === "23505") {
      throw new Error("An account already exists for that email.");
    }
    throw err;
  }
  await createSession(user.id);
  // Fire-and-forget welcome email — don't block signup
  void import("./email.server").then(({ sendWelcomeEmail }) =>
    sendWelcomeEmail(user.email, user.name),
  );
  return user;
}

export async function signIn(input: { email: string; password: string }) {
  await ensureAuthSchema();
  const { checkRateLimitSet, getClientIp } = await import("./rate-limit.server");
  const request = currentRequestForRateLimit();
  const ip = request ? getClientIp(request) : "unknown";
  const allowed = await checkRateLimitSet([
    { key: `signin:${normaliseEmail(input.email)}`, max: 5, windowSec: 15 * 60 },
    { key: `signin-ip:${ip}`, max: 30, windowSec: 15 * 60 },
  ]);
  if (!allowed) throw new Error("Too many sign-in attempts. Please wait 15 minutes and try again.");
  const result = await getPool().query<{
    id: string;
    email: string;
    name: string;
    password_hash: string;
    role: AuthRole;
  }>("select id, email, name, password_hash, role from users where email = $1", [
    normaliseEmail(input.email),
  ]);
  const row = result.rows[0];
  if (!row || !(await verifyPassword(input.password, row.password_hash))) {
    throw new Error("Email or password is incorrect.");
  }
  await createSession(row.id);
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

export async function signOut() {
  await ensureAuthSchema();
  const sessionId = getCookie(SESSION_COOKIE);
  if (sessionId) {
    await getPool().query("delete from sessions where id = $1", [sessionId]);
  }
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export async function currentUser(): Promise<AuthUser | null> {
  await ensureAuthSchema();
  const sessionId = getCookie(SESSION_COOKIE);
  if (!sessionId) return null;
  const result = await getPool().query<AuthUser & { app_role: string }>(
    `
    select users.id, users.email, users.name, users.role, users.app_role
    from sessions
    join users on users.id = sessions.user_id
    where sessions.id = $1 and sessions.expires_at > now()
    `,
    [sessionId],
  );
  const row = result.rows[0] ?? null;
  if (!row) {
    deleteCookie(SESSION_COOKIE, { path: "/" });
    return null;
  }
  const { app_role, ...rest } = row;
  const user: AuthUser = { ...rest, appRole: (app_role as "customer" | "business") ?? "customer" };
  return user;
}

export async function requireAdmin() {
  const user = await currentUser();
  if (!user || user.role !== "admin") {
    throw new Error("Admin access required.");
  }
  return user;
}

export async function requestPasswordReset(email: string) {
  await ensureAuthSchema();
  const normalised = normaliseEmail(email);
  const { checkRateLimitSet, getClientIp } = await import("./rate-limit.server");
  const request = currentRequestForRateLimit();
  const ip = request ? getClientIp(request) : "unknown";
  const allowed = await checkRateLimitSet([
    { key: `pwreset:${normalised}`, max: 3, windowSec: 60 * 60 },
    { key: `pwreset-ip:${ip}`, max: 10, windowSec: 60 * 60 },
  ]);
  if (!allowed) throw new Error("Too many reset attempts. Please wait an hour and try again.");
  const userResult = await getPool().query<{ id: string }>(
    "select id from users where email = $1",
    [normalised],
  );
  const userId = userResult.rows[0]?.id;
  if (!userId) return { ok: true }; // Don't reveal whether email exists

  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  await getPool().query(
    "insert into password_reset_tokens (token, user_id, expires_at) values ($1, $2, $3)",
    [token, userId, expires.toISOString()],
  );

  const resetUrl = `${(process.env.SITE_URL ?? "https://www.hunow.co.uk").replace(/\/$/, "")}/reset-password?token=${token}`;
  if (process.env.NODE_ENV !== "production") {
    console.info(`[Password Reset] ${normalised} → ${resetUrl}`);
  }
  // Send reset email (fire-and-forget in dev; blocking in prod so errors surface)
  const { sendPasswordResetEmail } = await import("./email.server");
  await sendPasswordResetEmail(normalised, resetUrl);
  return { ok: true, _devResetUrl: process.env.NODE_ENV !== "production" ? resetUrl : undefined };
}

export async function resetPassword(token: string, newPassword: string) {
  await ensureAuthSchema();
  const result = await getPool().query<{
    user_id: string;
    expires_at: string;
    used_at: string | null;
  }>("select user_id, expires_at, used_at from password_reset_tokens where token = $1", [token]);
  const row = result.rows[0];
  if (!row) throw new Error("Invalid or expired reset link.");
  if (row.used_at) throw new Error("This reset link has already been used.");
  if (new Date(row.expires_at) < new Date()) throw new Error("This reset link has expired.");

  const hash = await hashPassword(newPassword);
  await getPool().query("update users set password_hash = $1 where id = $2", [hash, row.user_id]);
  await getPool().query("update password_reset_tokens set used_at = now() where token = $1", [
    token,
  ]);
  await getPool().query("delete from sessions where user_id = $1", [row.user_id]);
  return { ok: true };
}

export async function listUsersForAdmin(): Promise<AdminUserRow[]> {
  await requireAdmin();
  const result = await getPool().query<{
    id: string;
    email: string;
    name: string;
    role: AuthRole;
    app_role: string;
    created_at: Date;
    updated_at: Date;
  }>(
    `
    select id, email, name, role, app_role, created_at, updated_at
    from users
    order by created_at asc
    `,
  );
  return result.rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    appRole: row.app_role,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }));
}

export async function updateUserRoleForAdmin(input: { userId: string; role: AuthRole }) {
  const admin = await requireAdmin();
  await ensureAuthSchema();

  if (admin.id === input.userId && input.role !== "admin") {
    const adminCount = await getPool().query<{ count: string }>(
      "select count(*)::text as count from users where role = 'admin'",
    );
    if (Number(adminCount.rows[0]?.count ?? 0) <= 1) {
      throw new Error("You cannot remove the final admin account.");
    }
  }

  const result = await getPool().query<{
    id: string;
    email: string;
    name: string;
    role: AuthRole;
    app_role: string;
    created_at: Date;
    updated_at: Date;
  }>(
    `
    update users
    set role = $2, updated_at = now()
    where id = $1
    returning id, email, name, role, app_role, created_at, updated_at
    `,
    [input.userId, input.role],
  );
  const row = result.rows[0];
  if (!row) throw new Error("User not found.");
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    appRole: row.app_role,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function updateUserAppRoleForAdmin(input: {
  userId: string;
  appRole: "customer" | "business";
}) {
  await requireAdmin();
  await ensureAuthSchema();

  const result = await getPool().query<{ id: string; app_role: string }>(
    `update users set app_role = $2, updated_at = now() where id = $1 returning id, app_role`,
    [input.userId, input.appRole],
  );
  const row = result.rows[0];
  if (!row) throw new Error("User not found.");
  return { id: row.id, appRole: row.app_role as "customer" | "business" };
}

export async function createUserForAdmin(input: {
  name: string;
  email: string;
  password: string;
  role: AuthRole;
  appRole: "customer" | "business";
}): Promise<AdminUserRow> {
  await requireAdmin();
  await ensureAuthSchema();

  const email = normaliseEmail(input.email);
  const name = input.name.trim();
  if (!name) throw new Error("Name is required.");
  if (!email || !email.includes("@")) throw new Error("Valid email is required.");
  if (!input.password || input.password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }
  if (!["user", "admin"].includes(input.role)) {
    throw new Error("Invalid system role.");
  }
  if (!["customer", "business"].includes(input.appRole)) {
    throw new Error("Invalid account type.");
  }

  const existing = await getPool().query("select id from users where email = $1", [email]);
  if (existing.rows.length > 0) {
    throw new Error("An account already exists for that email.");
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(input.password);

  const result = await getPool().query<{
    id: string;
    email: string;
    name: string;
    role: AuthRole;
    app_role: string;
    created_at: Date;
    updated_at: Date;
  }>(
    `
    insert into users (id, email, name, password_hash, role, app_role, created_at, updated_at)
    values ($1, $2, $3, $4, $5, $6, now(), now())
    returning id, email, name, role, app_role, created_at, updated_at
    `,
    [userId, email, name, passwordHash, input.role, input.appRole],
  );

  const row = result.rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    appRole: row.app_role,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function deleteUserForAdmin(userId: string) {
  const admin = await requireAdmin();
  await ensureAuthSchema();

  if (admin.id === userId) {
    throw new Error("You cannot delete your own account.");
  }

  const userRes = await getPool().query<{ role: string }>(
    "select role from users where id = $1",
    [userId],
  );
  if (!userRes.rows[0]) {
    throw new Error("User not found.");
  }

  if (userRes.rows[0].role === "admin") {
    const adminCount = await getPool().query<{ count: string }>(
      "select count(*)::text as count from users where role = 'admin'",
    );
    if (Number(adminCount.rows[0]?.count ?? 0) <= 1) {
      throw new Error("You cannot delete the final admin account.");
    }
  }

  await getPool().query("delete from sessions where user_id = $1", [userId]);
  await getPool().query("delete from password_reset_tokens where user_id = $1", [userId]);
  await getPool().query("delete from users where id = $1", [userId]);

  return { ok: true, id: userId };
}

export async function resetUserPasswordForAdmin(input: {
  userId: string;
  newPassword: string;
}) {
  await requireAdmin();
  await ensureAuthSchema();

  if (!input.newPassword || input.newPassword.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }

  const hash = await hashPassword(input.newPassword);
  const result = await getPool().query(
    "update users set password_hash = $1, updated_at = now() where id = $2 returning id",
    [hash, input.userId],
  );
  if (!result.rows[0]) {
    throw new Error("User not found.");
  }

  await getPool().query("delete from sessions where user_id = $1", [input.userId]);

  return { ok: true, id: input.userId };
}

// ---- Profile updates ----

export async function updateProfile(
  userId: string,
  data: { name?: string; avatarUrl?: string | null; bio?: string },
) {
  await ensureAuthSchema();
  const sets: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (data.name !== undefined) {
    sets.push(`name = $${i++}`);
    values.push(data.name.trim());
  }
  if (data.avatarUrl !== undefined) {
    sets.push(`avatar_url = $${i++}`);
    values.push(data.avatarUrl || null);
  }
  if (data.bio !== undefined) {
    sets.push(`bio = $${i++}`);
    values.push(data.bio);
  }
  if (sets.length === 0) return;
  sets.push("updated_at = now()");
  values.push(userId);
  await getPool().query(`update users set ${sets.join(", ")} where id = $${i}`, values);
}

export async function updatePassword(userId: string, currentPassword: string, newPassword: string) {
  await ensureAuthSchema();
  const result = await getPool().query<{ password_hash: string }>(
    "select password_hash from users where id = $1",
    [userId],
  );
  const row = result.rows[0];
  if (!row) throw new Error("User not found.");
  if (!(await verifyPassword(currentPassword, row.password_hash))) {
    throw new Error("Current password is incorrect.");
  }
  const hash = await hashPassword(newPassword);
  await getPool().query("update users set password_hash = $1, updated_at = now() where id = $2", [
    hash,
    userId,
  ]);
  // Invalidate all other sessions (keep current)
  const sessionId = getCookie(SESSION_COOKIE);
  await getPool().query("delete from sessions where user_id = $1 and id != $2", [
    userId,
    sessionId ?? "",
  ]);
}

export async function deleteAccount(userId: string, password: string) {
  await ensureAuthSchema();
  const result = await getPool().query<{ password_hash: string; email: string }>(
    "select password_hash, email from users where id = $1",
    [userId],
  );
  const row = result.rows[0];
  if (!row) throw new Error("User not found.");
  if (!(await verifyPassword(password, row.password_hash))) {
    throw new Error("Password is incorrect.");
  }
  // Anonymise article comments before deletion (no FK constraint)
  await getPool().query(
    "update article_comments set author_name = 'Deleted User', author_email = 'deleted@hunow.co.uk' where author_email = $1",
    [row.email],
  );
  // Remove newsletter subscription
  const removed = await getPool().query("delete from newsletter_subscribers where email = $1", [
    row.email,
  ]);
  if (removed.rowCount) {
    const { unsubscribeMailerLite } = await import("./mailerlite.server");
    await unsubscribeMailerLite(row.email);
  }
  // Delete user — CASCADE handles sessions, saved_items, reviews, listing_claims
  await getPool().query("delete from users where id = $1", [userId]);
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export interface PublicProfile {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  memberSince: number;
  reviews: {
    id: string;
    listingName: string;
    listingSlug: string | null;
    rating: number;
    body: string | null;
    createdAt: string;
  }[];
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  await ensureAuthSchema();
  const userResult = await getPool().query<{
    id: string;
    name: string;
    avatar_url: string | null;
    bio: string;
    created_at: string;
  }>("select id, name, avatar_url, bio, created_at from users where id = $1", [userId]);
  const user = userResult.rows[0];
  if (!user) return null;

  const reviewResult = await getPool().query<{
    id: string;
    rating: number;
    body: string | null;
    created_at: string;
    listing_name: string | null;
    listing_slug: string | null;
  }>(
    `select r.id, r.rating, r.body, r.created_at,
            l.data->>'name' as listing_name,
            l.data->>'slug' as listing_slug
     from reviews r
     left join listings l on l.id = r.listing_id
     where r.user_id = $1
       -- older databases have no moderation column, and there every review is public
       and coalesce(to_jsonb(r)->>'status', 'approved') = 'approved'
     order by r.created_at desc limit 10`,
    [userId],
  );

  return {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatar_url,
    bio: user.bio,
    memberSince: new Date(user.created_at).getFullYear(),
    reviews: reviewResult.rows.map((r) => ({
      id: r.id,
      listingName: r.listing_name ?? "Unknown place",
      listingSlug: r.listing_slug,
      rating: r.rating,
      body: r.body,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}

export async function getUserNewsletterPrefs(email: string) {
  await ensureAuthSchema();
  const result = await getPool().query<{ segments: string[] }>(
    "select segments from newsletter_subscribers where email = $1",
    [normaliseEmail(email)],
  );
  return {
    subscribed: Boolean(result.rows[0]),
    segments: (result.rows[0]?.segments as string[]) ?? [],
  };
}

export async function updateUserNewsletterPrefs(email: string, segments: string[]) {
  await ensureAuthSchema();
  const unique = ["all", ...Array.from(new Set(segments.filter((s) => s !== "all")))];
  await getPool().query("update newsletter_subscribers set segments = $2::jsonb where email = $1", [
    normaliseEmail(email),
    JSON.stringify(unique),
  ]);
}

function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

function isConfiguredAdmin(email: string) {
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email);
}

function currentRequestForRateLimit() {
  try {
    return getRequest();
  } catch {
    return undefined;
  }
}

/**
 * Creates the account a business owner sets up from an invite. The invite link proves they
 * control the email address, so there's no separate verification step.
 */
export async function createInvitedAccount(input: { email: string; name: string; password: string }) {
  await ensureAuthSchema();
  const email = normaliseEmail(input.email);
  const id = crypto.randomUUID();
  try {
    await getPool().query(
      "insert into users (id, email, name, password_hash, role, app_role) values ($1, $2, $3, $4, 'user', 'business')",
      [id, email, input.name.trim(), await hashPassword(input.password)],
    );
  } catch (err: any) {
    if (err?.code === "23505") throw new Error("An account already exists for that email. Sign in to accept.");
    throw err;
  }
  await createSession(id);
  return { id, email, name: input.name.trim() };
}

async function createSession(userId: string) {
  const id = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await getPool().query("insert into sessions (id, user_id, expires_at) values ($1, $2, $3)", [
    id,
    userId,
    expires.toISOString(),
  ]);
  setCookie(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("base64url");
  const derived = await scrypt(password, salt);
  return `scrypt:${salt}:${derived.toString("base64url")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const derived = await scrypt(password, salt);
  const expected = Buffer.from(hash, "base64url");
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

function scrypt(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}
