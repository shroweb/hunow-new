import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { reportServerError } from "./lib/monitoring.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  request: Request,
  response: Response,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  const error = consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`);
  console.error(error);
  void reportServerError(error, {
    source: "ssr_response",
    url: request.url,
    status: response.status,
  });
  const html = renderErrorPage();
  return new Response(html, {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// Pages that are the same for everyone. Anything that can show account details stays out.
const PRIVATE_PATHS =
  /^\/(admin|account|api|business|saved|sign-in|sign-up|login|register|forgot|reset|unsubscribe|places\/|_serverFn|_server)/;

/** Let Vercel's edge serve public pages while a fresh copy is made in the background. */
function addPageCaching(request: Request, response: Response): Response {
  if (request.method !== "GET" || response.status !== 200) return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  if (response.headers.has("set-cookie") || request.headers.has("authorization")) return response;
  // Signed-in people may be shown unpublished work
  if (/(^|;\s*)[\w.-]*session[\w.-]*=/i.test(request.headers.get("cookie") ?? "")) return response;
  if (PRIVATE_PATHS.test(new URL(request.url).pathname)) return response;
  const headers = new Headers(response.headers);
  headers.set("Vercel-CDN-Cache-Control", "public, s-maxage=120, stale-while-revalidate=3600");
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function addSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  // Prevent MIME sniffing
  headers.set("X-Content-Type-Options", "nosniff");
  // Prevent clickjacking
  headers.set("X-Frame-Options", "DENY");
  // Enable XSS protection in older browsers
  headers.set("X-XSS-Protection", "1; mode=block");
  // Referrer policy
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Permissions policy (restrict camera, microphone, geolocation)
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  // CSP — restrict scripts to same origin + trusted CDNs
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://nominatim.openstreetmap.org https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com",
      "frame-ancestors 'none'",
    ].join("; "),
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return addSecurityHeaders(
        addPageCaching(request, await normalizeCatastrophicSsrResponse(request, response)),
      );
    } catch (error) {
      console.error(error);
      void reportServerError(error, { source: "server_fetch", url: request.url });
      const html = renderErrorPage();
      return addSecurityHeaders(
        new Response(html, {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
