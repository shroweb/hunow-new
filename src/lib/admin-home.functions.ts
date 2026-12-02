import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Shows or hides a story on the homepage without touching anything else on it. */
export const setStoryOnHome = createServerFn({ method: "POST" })
  .inputValidator(z.object({ id: z.string().min(1), hidden: z.boolean() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    const { getPool, ensureSchema } = await import("./db.server");
    await requireAdmin();
    await ensureSchema();
    const result = await getPool().query(
      "update articles set data = jsonb_set(data, '{hideFromHome}', to_jsonb($2::boolean)) where id = $1",
      [data.id, data.hidden],
    );
    if (!result.rowCount) throw new Error("Story not found.");
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:");
    return { ok: true };
  });
