import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { openCookieSettings } from "@/components/CookieConsent";
import { buildSeoMeta } from "@/lib/seo-meta";

export const Route = createFileRoute("/privacy")({
  head: () =>
    buildSeoMeta({
      title: "Privacy Policy — HU NOW Data & Cookie Protection",
      description:
        "Learn how HU NOW collects, uses, and safeguards personal data, cookies, and reader information in accordance with UK GDPR standards.",
      path: "/privacy",
    }),
  component: Privacy,
});

function Privacy() {
  return (
    <PublicLayout>
      <div className="max-w-2xl mx-auto px-6 py-16 md:py-24">
        <h1 className="font-display text-5xl md:text-6xl uppercase mb-2">Privacy Policy</h1>
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-12">
          Last updated: 1 December 2026
        </p>

        <div className="prose prose-sm max-w-none space-y-8 text-foreground/80 leading-relaxed">
          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">Who we are</h2>
            <p>
              HU NOW is an independent Hull city guide operated as a sole trader based in Hull, UK.
              We can be contacted at{" "}
              <a href="mailto:hello@hunow.co.uk" className="underline">
                hello@hunow.co.uk
              </a>
              . For the purposes of UK GDPR, we are the data controller for the personal data
              described in this policy.
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">
              What data we collect
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Account data</strong> — name, email address, and password hash when you
                create an account.
              </li>
              <li>
                <strong>Profile data</strong> — optional avatar image and short biography if you
                choose to add them.
              </li>
              <li>
                <strong>Usage data</strong> — pages viewed and search terms entered, counted in our
                own database without your name or email. If you say yes to analytics cookies, Google
                Analytics also records your visit. Saved items are kept on your device, and with
                your account if you are signed in.
              </li>
              <li>
                <strong>Push notification tokens</strong> — if you opt in to push notifications,
                your browser's push subscription endpoint is stored so we can send you updates. You
                can withdraw consent at any time via your browser settings or your account page.
              </li>
              <li>
                <strong>Newsletter</strong> — your email address.
              </li>
              <li>
                <strong>Business enquiries</strong> — if you submit a claim or contact form, we
                retain your message and contact details to respond to your enquiry.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">
              How we use your data
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>To provide and maintain your user account.</li>
              <li>To send transactional emails such as password resets (via Resend).</li>
              <li>To send push notifications you have opted in to.</li>
              <li>
                To send the HU NOW newsletter if you have subscribed — you can unsubscribe at any
                time.
              </li>
              <li>To moderate user-generated content such as reviews and comments.</li>
              <li>To improve the site based on aggregated, anonymised usage patterns.</li>
            </ul>
            <p className="mt-4">
              Our legal basis is <strong>contract</strong> (user account),{" "}
              <strong>legitimate interests</strong> (counting page views, moderation), and{" "}
              <strong>consent</strong> (newsletter, push notifications, Google Analytics).
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">
              Who we share data with
            </h2>
            <p>We do not sell your personal data. We share data only with:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>
                <strong>Vercel</strong> — our hosting provider. Pages are served from its
                worldwide network and our server runs in London. See{" "}
                <a
                  href="https://vercel.com/legal/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Vercel's privacy policy
                </a>
                .
              </li>
              <li>
                <strong>Resend</strong> — used to send transactional and newsletter emails. See{" "}
                <a
                  href="https://resend.com/legal/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Resend's privacy policy
                </a>
                .
              </li>
              <li>
                <strong>Supabase</strong> — our database provider, used to store account and
                newsletter data in London.
              </li>
              <li>
                <strong>MailerLite</strong> — used to manage our newsletter list. See{" "}
                <a
                  href="https://www.mailerlite.com/legal/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  MailerLite's privacy policy
                </a>
                .
              </li>
              <li>
                <strong>Discord</strong> — when you send a message or submit an event or place, a copy
                goes to our private team channel so we can reply.
              </li>
              <li>
                <strong>Google Analytics</strong> — only if you say yes to analytics cookies.
              </li>
              <li>
                <strong>Maps and pictures</strong> — maps load from OpenStreetMap or Mapbox, and some
                pictures from Unsplash, Wikimedia Commons and event venues. Those services receive
                your IP address when your browser asks for them.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">
              How long we keep data
            </h2>
            <p>
              Account data is retained for as long as your account is active. If you delete your
              account, your personal data is removed within 30 days. Anonymised usage statistics may
              be retained indefinitely.
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">Your rights</h2>
            <p>Under UK GDPR you have the right to:</p>
            <ul className="list-disc pl-5 space-y-2 mt-3">
              <li>Access the personal data we hold about you.</li>
              <li>Correct inaccurate data.</li>
              <li>Request erasure of your data ("right to be forgotten").</li>
              <li>Object to or restrict processing.</li>
              <li>Data portability — receive your data in a machine-readable format.</li>
              <li>Withdraw consent at any time where processing is based on consent.</li>
            </ul>
            <p className="mt-4">
              To exercise any of these rights, email{" "}
              <a href="mailto:hello@hunow.co.uk" className="underline">
                hello@hunow.co.uk
              </a>
              . We will respond within 30 days. You also have the right to lodge a complaint with
              the{" "}
              <a
                href="https://ico.org.uk/make-a-complaint/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                Information Commissioner's Office (ICO)
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">Cookies</h2>
            <p>
              A session cookie keeps you signed in if you have an account. Your browser also stores
              things you ask it to remember, such as saved items and your cookie choice. Google
              Analytics cookies (their names start with _ga) are set only if you say yes, and you
              can change your mind at any time.
            </p>
            <p className="mt-3">
              <button type="button" onClick={openCookieSettings} className="underline">
                Change your cookie choice
              </button>
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">
              Changes to this policy
            </h2>
            <p>
              We may update this policy from time to time. Material changes will be communicated by
              updating the "Last updated" date above. Continued use of the site after a change
              constitutes acceptance of the updated policy.
            </p>
          </section>

          <section>
            <h2 className="font-display text-2xl uppercase text-foreground mb-3">Contact</h2>
            <p>
              Questions about this policy?{" "}
              <a href="mailto:hello@hunow.co.uk" className="underline">
                hello@hunow.co.uk
              </a>
            </p>
          </section>
        </div>
      </div>
    </PublicLayout>
  );
}
