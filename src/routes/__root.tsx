import { absoluteImageUrl } from "@/lib/seo-meta";
import { CookieConsent } from "@/components/CookieConsent";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { getSettings } from "../lib/settings.functions";
// Pop-up notices load once the page is idle, so their code isn't in every page's first download
const Toaster = lazy(() => import("../components/ui/sonner").then((m) => ({ default: m.Toaster })));
function LazyToaster() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return ready ? (
    <Suspense fallback={null}>
      <LazyToaster />
    </Suspense>
  ) : null;
}
import { NotFoundPage } from "../components/NotFoundPage";

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  // Auto-recover once when a new deploy invalidates lazy-loaded JS chunk hashes
  useEffect(() => {
    if (typeof window === "undefined") return;
    const msg = error?.message || "";
    const isStaleChunk =
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
        msg,
      );
    if (!isStaleChunk) return;
    const key = `hunow:chunk-reload:${window.location.pathname}`;
    try {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, "1");
        window.location.reload();
      }
    } catch {
      // ignore storage errors
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                try {
                  localStorage.removeItem("hunow:store:v4");
                } catch {}
                window.location.reload();
              } else {
                router.invalidate();
                reset();
              }
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    try {
      const settings = await getSettings();
      return { settings };
    } catch {
      return { settings: {} as Record<string, string> };
    }
  },
  head: ({ loaderData }) => {
    const s = loaderData?.settings ?? {};
    const siteName = s.site_name || "HU NOW";
    const tagline = s.site_tagline || "Hull's Independent City Guide";
    const desc =
      s.meta_description || "Events, places, stories and independent businesses across Hull.";
    const ogDesc =
      s.meta_description_og || "Find what's on, where to eat and what to explore in Hull.";
    const title = `${siteName} — ${tagline}`;
    return {
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        { name: "theme-color", content: "#0b1424" },
        { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#0b1424" },
        { name: "application-name", content: siteName },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
        { name: "apple-mobile-web-app-title", content: siteName },
        { name: "msapplication-TileColor", content: "#0b1424" },
        { name: "msapplication-tap-highlight", content: "no" },
        { name: "format-detection", content: "telephone=no" },
        { title },
        { name: "description", content: desc },
        { name: "author", content: siteName },
        { property: "og:site_name", content: siteName },
        { property: "og:locale", content: "en_GB" },
        { property: "og:title", content: title },
        { property: "og:description", content: ogDesc },
        { property: "og:type", content: "website" },
        { property: "og:image", content: absoluteImageUrl(s.og_image) },
        { name: "twitter:image", content: absoluteImageUrl(s.og_image) },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: ogDesc },
        ...(s.social_twitter
          ? [{ name: "twitter:site", content: `@${s.social_twitter.replace(/^@/, "")}` }]
          : []),
        ...(s.gsc_verify ? [{ name: "google-site-verification", content: s.gsc_verify }] : []),
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "manifest", href: "/manifest.json" },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48.png" },
        { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
        { rel: "icon", type: "image/png", sizes: "512x512", href: "/icon-512.png" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
        {
          rel: "apple-touch-startup-image",
          href: "/splash-portrait.png",
          media: "(orientation: portrait)",
        },
        {
          rel: "apple-touch-startup-image",
          href: "/splash-landscape.png",
          media: "(orientation: landscape)",
        },
        {
          rel: "alternate",
          type: "application/rss+xml",
          title: `${siteName} — Articles`,
          href: "/feed.articles.rss",
        },
        {
          rel: "alternate",
          type: "application/rss+xml",
          title: `${siteName} — Events`,
          href: "/feed.events.rss",
        },
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "/fonts/inter-latin.woff2",
          crossOrigin: "anonymous",
        },
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "/fonts/bebas-neue-latin.woff2",
          crossOrigin: "anonymous",
        },
      ],
      scripts: [
        // Global Organisation + WebSite schema (entity & Sitelinks Search Box)
        {
          type: "application/ld+json",
          children: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: siteName,
              url: "https://www.hunow.co.uk",
              logo: "https://www.hunow.co.uk/hunow.jpg",
              description: desc,
              address: {
                "@type": "PostalAddress",
                addressLocality: "Kingston upon Hull",
                addressRegion: "East Riding of Yorkshire",
                addressCountry: "GB",
              },
              areaServed: {
                "@type": "AdministrativeArea",
                name: "Kingston upon Hull and East Riding of Yorkshire",
              },
              sameAs: [
                s.social_facebook,
                s.social_instagram
                  ? `https://instagram.com/${s.social_instagram.replace(/^@/, "")}`
                  : undefined,
                s.social_twitter
                  ? `https://twitter.com/${s.social_twitter.replace(/^@/, "")}`
                  : undefined,
                s.social_tiktok,
                s.social_youtube,
              ].filter(Boolean),
            },
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: siteName,
              url: "https://www.hunow.co.uk",
              potentialAction: {
                "@type": "SearchAction",
                target: {
                  "@type": "EntryPoint",
                  urlTemplate: "https://www.hunow.co.uk/search?q={search_term_string}",
                },
                "query-input": "required name=search_term_string",
              },
            },
          ]),
        },
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => <NotFoundPage />,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { settings } = Route.useLoaderData();

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const register = () => {
        void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
      };
      if (document.readyState === "complete") {
        register();
      } else {
        window.addEventListener("load", register, { once: true });
        return () => window.removeEventListener("load", register);
      }
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <CookieConsent gaId={settings?.ga_id} />
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
