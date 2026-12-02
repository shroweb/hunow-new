import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const INVITE_DAYS = 14;
const siteUrl = () => (process.env.SITE_URL ?? "https://www.hunow.co.uk").replace(/\/$/, "");

async function hashToken(token: string) {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(token).digest("hex");
}

async function listingName(listingId: string) {
  const { getPool } = await import("./db.server");
  const r = await getPool().query<{ name: string }>("select data->>'name' as name from listings where id = $1", [listingId]);
  const name = r.rows[0]?.name;
  if (!name) throw new Error("Place not found.");
  return name;
}

export interface OwnerInfo {
  listingId: string;
  owner?: { id: string; name: string; email: string };
  invite?: { id: string; email: string; createdAt: string; expiresAt: string; expired: boolean };
}

/** Who owns each place, and any invite still waiting. For the admin Places list. */
export const getListingOwnership = createServerFn({ method: "GET" }).handler(async (): Promise<OwnerInfo[]> => {
  const { requireAdmin } = await import("./auth.server");
  const { getPool, ensureSchema } = await import("./db.server");
  await requireAdmin();
  await ensureSchema();
  const pool = getPool();
  const [owners, invites] = await Promise.all([
    pool.query<{ listing_id: string; id: string; name: string; email: string }>(
      `select l.id as listing_id, u.id, u.name, u.email from listings l
         join users u on u.id = l.data->>'ownerUserId'`,
    ),
    pool.query<{ id: string; listing_id: string; email: string; created_at: Date; expires_at: Date }>(
      `select distinct on (listing_id) id, listing_id, email, created_at, expires_at from listing_invites
        where accepted_at is null and revoked_at is null order by listing_id, created_at desc`,
    ),
  ]);
  const map = new Map<string, OwnerInfo>();
  for (const o of owners.rows) map.set(o.listing_id, { listingId: o.listing_id, owner: { id: o.id, name: o.name, email: o.email } });
  for (const i of invites.rows) {
    const entry = map.get(i.listing_id) ?? { listingId: i.listing_id };
    entry.invite = {
      id: i.id,
      email: i.email,
      createdAt: new Date(i.created_at).toISOString(),
      expiresAt: new Date(i.expires_at).toISOString(),
      expired: new Date(i.expires_at) < new Date(),
    };
    map.set(i.listing_id, entry);
  }
  return [...map.values()];
});

/**
 * Gives a place an owner. Someone with an account gets it straight away; anyone else is
 * emailed an invitation to create one. The link is returned too, in case email fails.
 */
export const inviteListingOwner = createServerFn({ method: "POST" })
  .inputValidator(z.object({ listingId: z.string().min(1), email: z.string().email().max(254), name: z.string().max(120).optional() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    const { getPool, ensureSchema, findUserByEmail, assignListingOwner } = await import("./db.server");
    const admin = await requireAdmin();
    await ensureSchema();
    const email = data.email.trim().toLowerCase();
    const place = await listingName(data.listingId);
    const pool = getPool();
    const email$ = await import("./email.server");

    const existing = await findUserByEmail(email);
    if (existing) {
      await assignListingOwner(data.listingId, existing.id);
      await pool.query(
        "update listing_invites set revoked_at = now() where listing_id = $1 and accepted_at is null and revoked_at is null",
        [data.listingId],
      );
      const emailed = await email$.sendListingAssignedEmail(email, place, existing.name).then(() => true, () => false);
      return { status: "assigned" as const, name: existing.name, emailed };
    }

    const { randomBytes, randomUUID } = await import("node:crypto");
    const token = randomBytes(32).toString("base64url");
    // Only one open invite per place: a new one replaces the old
    await pool.query(
      "update listing_invites set revoked_at = now() where listing_id = $1 and accepted_at is null and revoked_at is null",
      [data.listingId],
    );
    await pool.query(
      `insert into listing_invites (id, token_hash, listing_id, email, name, invited_by, expires_at)
       values ($1, $2, $3, $4, $5, $6, now() + interval '${INVITE_DAYS} days')`,
      [randomUUID(), await hashToken(token), data.listingId, email, data.name?.trim() || null, admin.id],
    );
    const inviteUrl = `${siteUrl()}/business/invite/${token}`;
    const emailed = await email$.sendListingInviteEmail(email, place, inviteUrl, data.name?.trim()).then(
      () => true,
      (err) => {
        console.error("[invite] email failed:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
        return false;
      },
    );
    return { status: "invited" as const, emailed, inviteUrl };
  });

export const cancelListingInvite = createServerFn({ method: "POST" })
  .inputValidator(z.object({ inviteId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    const { getPool } = await import("./db.server");
    await requireAdmin();
    await getPool().query("update listing_invites set revoked_at = now() where id = $1 and accepted_at is null", [data.inviteId]);
    return { ok: true };
  });

export const removeListingOwner = createServerFn({ method: "POST" })
  .inputValidator(z.object({ listingId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    const { getPool } = await import("./db.server");
    await requireAdmin();
    await getPool().query("update listings set data = data - 'ownerUserId', updated_at = now() where id = $1", [data.listingId]);
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:");
    return { ok: true };
  });

async function findInvite(token: string) {
  const { getPool, ensureSchema } = await import("./db.server");
  await ensureSchema();
  const r = await getPool().query<{
    id: string; listing_id: string; email: string; name: string | null; expires_at: Date; accepted_at: Date | null; revoked_at: Date | null; listing_name: string | null;
  }>(
    `select i.id, i.listing_id, i.email, i.name, i.expires_at, i.accepted_at, i.revoked_at, l.data->>'name' as listing_name
       from listing_invites i left join listings l on l.id = i.listing_id where i.token_hash = $1`,
    [await hashToken(token)],
  );
  return r.rows[0] ?? null;
}

/** What the invite page needs to know. Says nothing about other accounts. */
export const getListingInvite = createServerFn({ method: "GET" })
  .inputValidator(z.object({ token: z.string().min(20).max(200) }))
  .handler(async ({ data }) => {
    const invite = await findInvite(data.token);
    if (!invite || invite.revoked_at || !invite.listing_name) return { state: "invalid" as const };
    if (invite.accepted_at) return { state: "used" as const, listingName: invite.listing_name };
    if (new Date(invite.expires_at) < new Date()) return { state: "expired" as const, listingName: invite.listing_name };
    const { currentUser } = await import("./auth.server");
    const { findUserByEmail } = await import("./db.server");
    const [user, account] = await Promise.all([currentUser().catch(() => null), findUserByEmail(invite.email)]);
    return {
      state: "open" as const,
      listingName: invite.listing_name,
      email: invite.email,
      name: invite.name ?? "",
      hasAccount: Boolean(account),
      signedInAs: user?.email ?? null,
    };
  });

/** Accepts an invite: by creating the account, or as the signed-in owner of the invited email. */
export const acceptListingInvite = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      token: z.string().min(20).max(200),
      name: z.string().trim().min(1).max(120).optional(),
      password: z.string().min(8, "Your password needs at least 8 characters.").max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { checkRateLimit, getClientIp } = await import("./rate-limit.server");
    const { getRequest } = await import("@tanstack/start-server-core");
    const request = getRequest();
    if (!(await checkRateLimit(`invite:${request ? getClientIp(request) : "unknown"}`, 10, 60 * 60))) {
      throw new Error("Too many attempts. Please try again later.");
    }
    const invite = await findInvite(data.token);
    if (!invite || invite.revoked_at || invite.accepted_at || new Date(invite.expires_at) < new Date()) {
      throw new Error("This invitation is no longer valid. Ask HU NOW for a new one.");
    }
    const { currentUser, createInvitedAccount } = await import("./auth.server");
    const { getPool, assignListingOwner, findUserByEmail } = await import("./db.server");

    let userId: string;
    const user = await currentUser().catch(() => null);
    if (user) {
      if (user.email.toLowerCase() !== invite.email) {
        throw new Error(`This invitation is for ${invite.email}. Sign out and use that email to accept it.`);
      }
      userId = user.id;
    } else {
      if (await findUserByEmail(invite.email)) throw new Error("You already have an account. Sign in to accept.");
      if (!data.name || !data.password) throw new Error("Enter your name and choose a password.");
      userId = (await createInvitedAccount({ email: invite.email, name: data.name, password: data.password })).id;
    }

    // Accept exactly once, even if the button is pressed twice
    const claimed = await getPool().query(
      "update listing_invites set accepted_at = now(), accepted_user_id = $2 where id = $1 and accepted_at is null returning id",
      [invite.id, userId],
    );
    if (!claimed.rowCount) throw new Error("This invitation has already been used.");
    await assignListingOwner(invite.listing_id, userId);
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:");
    return { ok: true, listingName: invite.listing_name };
  });
