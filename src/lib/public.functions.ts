import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const subscribeNewsletter = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email: z.string().email(),
      segments: z.array(z.enum(["events", "offers", "businesses"])).default([]),
    }),
  )
  .handler(async ({ data }) => {
    const { checkRateLimit, getClientIp } = await import("./rate-limit.server");
    const { getRequest } = await import("@tanstack/start-server-core");
    const request = getRequest();
    const ip = request ? getClientIp(request) : "unknown";
    const allowed = await checkRateLimit(`newsletter:${ip}`, 10, 60 * 60);
    if (!allowed) throw new Error("Too many subscription attempts. Please try again later.");
    const { addNewsletterSubscriber } = await import("./db.server");
    await addNewsletterSubscriber(data.email, data.segments);
    // Our own list is saved first, so a MailerLite problem never loses a sign-up
    const { addMailerLiteSubscriber } = await import("./mailerlite.server");
    await addMailerLiteSubscriber(data.email.trim().toLowerCase());
    return { ok: true };
  });

export const unsubscribeNewsletter = createServerFn({ method: "GET" })
  .inputValidator(z.object({ token: z.string().min(12) }))
  .handler(async ({ data }) => {
    const { unsubscribeNewsletterToken } = await import("./db.server");
    const email = await unsubscribeNewsletterToken(data.token);
    if (email) {
      const { unsubscribeMailerLite } = await import("./mailerlite.server");
      await unsubscribeMailerLite(email);
    }
    return { ok: Boolean(email), email };
  });

export const submitForReview = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      id: z.string().min(1),
      type: z.enum(["event", "listing"]),
      title: z.string().min(1),
      contactName: z.string().min(1),
      contactEmail: z.string().email(),
      data: z.record(z.string()),
      status: z.literal("pending"),
      createdAt: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { checkRateLimit } = await import("./rate-limit.server");
    const allowed = await checkRateLimit(`submit:${data.contactEmail}`, 5, 60 * 60);
    if (!allowed) throw new Error("Too many submissions. Please try again later.");
    const { addPublicSubmission } = await import("./db.server");
    await addPublicSubmission(data);
    const [{ sendAdminAlert }, { sendLeadToDiscord }] = await Promise.all([
      import("./email.server"),
      import("./discord.server"),
    ]);
    // Awaited, because the server can stop as soon as it has replied
    await Promise.allSettled([
      sendAdminAlert(
        `New ${data.type} submission: ${data.title}`,
        `From: ${data.contactName} (${data.contactEmail})\nType: ${data.type}\nTitle: ${data.title}`,
      ),
      sendLeadToDiscord({
        heading: data.type === "event" ? "New event" : "New place",
        title: data.title,
        name: data.contactName,
        email: data.contactEmail,
        fields: data.data,
      }),
    ]);
    return { ok: true };
  });

export const submitContact = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      name: z.string().min(1),
      email: z.string().email(),
      enquiryType: z.enum(["news-tip", "press-release", "general"]),
      subject: z.string().min(1),
      message: z.string().min(10),
    }),
  )
  .handler(async ({ data }) => {
    const { checkRateLimit, getClientIp } = await import("./rate-limit.server");
    const { getRequest } = await import("@tanstack/start-server-core");
    const request = getRequest();
    const ip = request ? getClientIp(request) : "unknown";
    const allowed = await checkRateLimit(`contact:${ip}`, 5, 60 * 60);
    if (!allowed) throw new Error("Too many contact submissions. Please try again later.");
    const { addPublicSubmission } = await import("./db.server");
    await addPublicSubmission({
      id: crypto.randomUUID(),
      type: "contact",
      title: `[${data.enquiryType}] ${data.subject}`,
      contactName: data.name,
      contactEmail: data.email,
      data: { enquiryType: data.enquiryType, subject: data.subject, message: data.message },
      status: "pending",
      createdAt: new Date().toISOString(),
    });
    const [{ sendAdminAlert }, { sendLeadToDiscord }] = await Promise.all([
      import("./email.server"),
      import("./discord.server"),
    ]);
    await Promise.allSettled([
      sendAdminAlert(
        `Contact: ${data.subject}`,
        `From: ${data.name} (${data.email})\nType: ${data.enquiryType}\n\n${data.message}`,
      ),
      sendLeadToDiscord({
        heading: data.subject.startsWith("Advertising enquiry") ? "New advertising enquiry" : "New message",
        title: data.subject,
        name: data.name,
        email: data.email,
        fields: { enquiryType: data.enquiryType, message: data.message },
      }),
    ]);
    return { ok: true };
  });

export const redeemOffer = createServerFn({ method: "POST" })
  .inputValidator(z.object({ offerId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { checkRateLimit, getClientIp } = await import("./rate-limit.server");
    const { getRequest } = await import("@tanstack/start-server-core");
    const request = getRequest();
    const ip = request ? getClientIp(request) : "unknown";
    const allowed = await checkRateLimit(`redeem:${ip}`, 10, 60 * 60);
    if (!allowed) throw new Error("Too many redemption attempts. Please try again later.");
    const { incrementOfferRedemption } = await import("./db.server");
    const offer = await incrementOfferRedemption(data.offerId);
    return { ok: true, offer };
  });

export const getLocalStatusFn = createServerFn({ method: "GET" })
  .handler(async () => {
    const { getLiveLocalStatus } = await import("./local-status.server");
    return getLiveLocalStatus();
  });
