// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "vercel",
    output: {
      dir: ".vercel/output",
      serverDir: ".vercel/output/functions/__server.func",
      publicDir: ".vercel/output/static",
    },
    // @ts-expect-error the wrapper passes Vercel options to Nitro but leaves them out of its types
    vercel: {
      // Same city as the database: from the US default every query crossed the Atlantic
      functions: { regions: ["lhr1"] },
      config: {
        images: {
          sizes: [400, 800, 1600],
          domains: [],
          remotePatterns: [
            { protocol: "https", hostname: "^.*\\.public\\.blob\\.vercel-storage\\.com$" },
          ],
          formats: ["image/webp"],
          minimumCacheTTL: 2678400,
        },
        functions: {
          "__server.func": {
            memory: 1024,
          },
        },
      },
    },
  },
});
