import process from "node:process";

const API = "https://connect.mailerlite.com/api";

/** MailerLite is optional: without MAILERLITE_API_KEY the site keeps its own list only. */
async function call(path: string, method: "POST" | "PUT", body: unknown): Promise<boolean> {
  const key = process.env.MAILERLITE_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    // Never log the body: it holds the subscriber's address
    if (!res.ok) console.error(`[mailerlite] ${method} ${path.split("/")[1]} failed: ${res.status}`);
    return res.ok;
  } catch (error) {
    console.error("[mailerlite] request failed:", error instanceof Error ? error.name : "unknown");
    return false;
  }
}

export function addMailerLiteSubscriber(email: string): Promise<boolean> {
  const group = process.env.MAILERLITE_GROUP_ID;
  return call("/subscribers", "POST", {
    email,
    ...(group ? { groups: [group] } : {}),
    // Filling in the form is a fresh request, so it reverses an earlier unsubscribe
    status: "active",
    resubscribe: true,
  });
}

export function unsubscribeMailerLite(email: string): Promise<boolean> {
  return call(`/subscribers/${encodeURIComponent(email)}`, "PUT", { status: "unsubscribed" });
}
