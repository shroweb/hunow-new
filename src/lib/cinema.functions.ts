import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const fetchCinemaShowtimes = createServerFn({ method: "GET" })
  .inputValidator(z.object({ cinema: z.string().min(1).max(50) }))
  .handler(async ({ data }) => {
    const { getCinemaShowtimes } = await import("./db.server");
    return getCinemaShowtimes(data.cinema);
  });
