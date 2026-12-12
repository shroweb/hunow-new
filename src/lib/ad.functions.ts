import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AdPlacement as Ad } from "@/types";

export const trackAdEvent = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      adId: z.string().min(1),
      eventType: z.enum(["impression", "click"]),
    }),
  )
  .handler(async ({ data }) => {
    const { recordAdEvent } = await import("./db.server");
    const ad = await recordAdEvent(data.adId, data.eventType);
    return { ok: true, ad };
  });

/** Ads running today (public fields only). Small, so pages don't need the whole site's data for ads. */
export const getActiveAds = createServerFn({ method: "GET" }).handler(async () => {
  const { getPool } = await import("./db.server");
  const today = new Date().toISOString().slice(0, 10);
  const rows = (await getPool().query(`select data from ads where data->>'status' = 'active'`)).rows as { data: Ad }[];
  return rows
    .map((r) => r.data)
    .filter((a) => a.startDate <= today && a.endDate >= today)
    .map((a) => ({ ...a, impressions: 0, clicks: 0 }));
});
