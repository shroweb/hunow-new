import process from "node:process";

export interface LeadAlert {
  heading: string;
  title: string;
  name: string;
  email: string;
  fields: Record<string, string>;
}

/** People type this text, so it must not be able to format itself or hide a link.
 * Pings are switched off for the whole message with allowed_mentions. */
export function plainText(value: string, max: number): string {
  const escaped = value.replace(/([\\`*_~|>[\]()#])/g, "\\$1").trim();
  return escaped.length > max ? `${escaped.slice(0, max - 1)}…` : escaped;
}

const LABELS: Record<string, string> = {
  enquiryType: "Enquiry type",
  contactName: "Contact",
  contactEmail: "Contact email",
  ticketUrl: "Ticket link",
  email: "Business email",
};

export function buildLeadMessage(alert: LeadAlert) {
  const skip = new Set(["title", "name", "subject", "contactName", "contactEmail"]);
  const details = Object.entries(alert.fields)
    .filter(([key, value]) => value?.trim() && !skip.has(key))
    .slice(0, 12)
    .map(([key, value]) => ({
      name: LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1),
      value: plainText(value, 700),
      inline: value.length < 40,
    }));
  return {
    allowed_mentions: { parse: [] as string[] },
    embeds: [
      {
        author: { name: "HU NOW" },
        title: plainText(`${alert.heading}: ${alert.title}`, 250),
        url: "https://www.hunow.co.uk/admin/submissions",
        color: 0xffd500,
        fields: [
          { name: "From", value: plainText(alert.name, 200), inline: true },
          { name: "Email", value: plainText(alert.email, 200), inline: true },
          ...details,
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/** Posts a submission to the leads channel. Does nothing until DISCORD_LEADS_WEBHOOK is set. */
export async function sendLeadToDiscord(alert: LeadAlert): Promise<boolean> {
  const url = process.env.DISCORD_LEADS_WEBHOOK;
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildLeadMessage(alert)),
      signal: AbortSignal.timeout(5000),
    });
    // Log the status only: the address is a secret and the body holds personal details
    if (!res.ok) console.error(`[discord] lead alert failed: ${res.status}`);
    return res.ok;
  } catch (error) {
    console.error("[discord] lead alert failed:", error instanceof Error ? error.name : "unknown");
    return false;
  }
}
