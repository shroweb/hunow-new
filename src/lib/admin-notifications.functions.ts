import { createServerFn } from "@tanstack/react-start";
import type { Submission } from "@/types";

export interface AdminNotification {
  id: string;
  kind: Submission["type"];
  title: string;
  from: string;
  createdAt: string;
}

export interface AdminNotifications {
  items: AdminNotification[];
  counts: { inbox: number; comments: number; claims: number; reviews: number };
}

/** Everything waiting for an administrator, newest first. */
export const getAdminNotifications = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminNotifications> => {
    const { requireAdmin } = await import("./auth.server");
    const { getPool, ensureSchema } = await import("./db.server");
    const { ensureSchemaOnce } = await import("./db.server.review");
    await requireAdmin();
    await ensureSchema();
    await ensureSchemaOnce();
    const pool = getPool();
    const [items, counts] = await Promise.all([
      pool.query<{ id: string; data: Submission; created_at: Date }>(
        "select id, data, created_at from submissions where status = 'pending' order by created_at desc limit 20",
      ),
      pool.query<{ inbox: number; comments: number; claims: number; reviews: number }>(
        `select
           (select count(*)::int from submissions where status = 'pending') as inbox,
           (select count(*)::int from article_comments where approved = false) as comments,
           (select count(*)::int from listing_claims where status = 'pending') as claims,
           (select count(*)::int from reviews where status = 'pending') as reviews`,
      ),
    ]);
    return {
      items: items.rows.map((row) => ({
        id: row.id,
        kind: row.data.type,
        title: row.data.type === "contact" ? row.data.data?.subject || row.data.title : row.data.title,
        from: row.data.contactName,
        createdAt: new Date(row.created_at).toISOString(),
      })),
      counts: counts.rows[0],
    };
  },
);
