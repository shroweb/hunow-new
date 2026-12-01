import { Link, useRouterState } from "@tanstack/react-router";
import { BottomNav } from "./BottomNav";
import { PullToRefresh } from "./PullToRefresh";
import { useEffect, useState, type ReactNode, useRef } from "react";
import { NAV_SECTIONS } from "@/lib/nav";
import { findTaxonomy, sectionTaxonomySlug, sectionHref } from "@/lib/taxonomy";
import { getCurrentUser } from "@/lib/auth.functions";
import { subscribeNewsletter } from "@/lib/public.functions";
import { getSettingsOnce } from "@/lib/settings.functions";
import { trackAnalyticsEvent } from "@/lib/analytics.functions";
import { CommandPalette } from "@/components/CommandPalette";
import { PwaEnhancements } from "@/components/PwaEnhancements";

const FESTIVAL_PATHS: Record<string, string> = {
  "hull-fair": "/hull-fair",
  "hull-fireworks-2026": "/guides/hull-bonfire-night-fireworks-guide-2026",
  "hull-city": "/hull-city-fixtures",
  "hull-fc": "/hull-fc-fixtures",
  "hull-kr": "/hull-kr-fixtures",
  "humber-street-sesh": "/humber-street-sesh",
  "freedom-festival": "/freedom-festival",
  "christmas-lights-switch-on": "/christmas-lights-switch-on",
  "hull-pride": "/hull-pride",
};

const navLink = (active: boolean) =>
  `relative flex items-center whitespace-nowrap after:absolute after:inset-x-0 after:bottom-0 after:h-[5px] after:origin-left after:bg-accent after:transition-transform after:duration-200 ${
    active ? "after:scale-x-100" : "after:scale-x-0 hover:after:scale-x-100"
  }`;

export function PublicLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState<string | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // While the phone menu is open the page behind it should not scroll
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);
  const [accountLabel, setAccountLabel] = useState("Sign in");
  const [ticker, setTicker] = useState<{ enabled: boolean; text: string }>({
    enabled: true,
    text: "Hull Fair: 9–17 October on Walton Street · Humber High Tide: 18:42 · Weather: 14°C Overcast",
  });

  useEffect(() => {
    getSettingsOnce()
      .then((s) => {
        if (s) {
          setTicker({
            enabled: s.header_ticker_enabled !== "false",
            text:
              s.header_ticker_text ||
              "Hull Fair: 9–17 October on Walton Street · Humber High Tide: 18:42 · Weather: 14°C Overcast",
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    getCurrentUser()
      .then((user) => setAccountLabel(user ? "Account" : "Sign in"))
      .catch(() => setAccountLabel("Sign in"));
  }, []);

  useEffect(() => {
    void trackAnalyticsEvent({ data: { eventType: "pageview", path: pathname } }).catch(() => {});
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isK = e.key === "k" || e.key === "K";
      if (isK && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === "/" && !cmdOpen) {
        const t = e.target as HTMLElement | null;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        e.preventDefault();
        setCmdOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cmdOpen]);

  return (
    <div className="site min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-foreground focus:text-background focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:uppercase focus:tracking-widest"
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className="pwa-nav sticky top-0 z-50 bg-background border-b border-border"
        onMouseLeave={() => setOpen(null)}
      >
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between gap-4 h-[68px] lg:h-[84px]">
          <Link
            to="/"
            className="shrink-0"
            aria-label="HU NOW home"
            onMouseEnter={() => setOpen(null)}
          >
            <img
              src="/hunow-logo.svg"
              alt="HU NOW"
              width={940}
              height={475}
              className="h-11 lg:h-[54px] w-auto"
            />
          </Link>

          <div className="hidden lg:flex self-stretch items-stretch gap-5 xl:gap-7 text-[15px] font-medium">
            {NAV_SECTIONS.filter((s) => s.slug !== "more").map((s) => {
              const href = sectionHref(s.slug);
              const current =
                pathname === href ||
                pathname.startsWith(`/c/${s.slug}`) ||
                (s.slug === "whats-on" &&
                  ["/hull-city-fixtures", "/hull-fc-fixtures", "/hull-kr-fixtures"].includes(
                    pathname,
                  ));
              return (
                <a
                  key={s.slug}
                  href={href}
                  onMouseEnter={() => setOpen(s.slug)}
                  onFocus={() => setOpen(s.slug)}
                  aria-current={current ? "page" : undefined}
                  className={navLink(current || open === s.slug)}
                >
                  {s.label}
                </a>
              );
            })}
            <Link
              to="/stories"
              className={navLink(pathname.startsWith("/stories"))}
              onMouseEnter={() => setOpen(null)}
            >
              Stories
            </Link>
            <Link
              to="/places"
              className={navLink(pathname.startsWith("/places"))}
              onMouseEnter={() => setOpen(null)}
            >
              Places
            </Link>
            {NAV_SECTIONS.filter((s) => s.slug === "more").map((s) => {
              const href = sectionHref(s.slug);
              const current = pathname === href || pathname.startsWith(`/c/${s.slug}`);
              return (
                <a
                  key={s.slug}
                  href={href}
                  onMouseEnter={() => setOpen(s.slug)}
                  onFocus={() => setOpen(s.slug)}
                  aria-current={current ? "page" : undefined}
                  className={navLink(current || open === s.slug)}
                >
                  More
                </a>
              );
            })}
          </div>

          <div className="flex items-center gap-1" onMouseEnter={() => setOpen(null)}>
            <button
              onClick={() => setCmdOpen(true)}
              className="grid size-11 place-items-center hover:bg-muted transition-colors"
              aria-label="Search"
              title="Search (⌘K)"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
            </button>
            <Link
              to="/saved"
              className="hidden sm:grid size-11 place-items-center hover:bg-muted transition-colors"
              aria-label="Saved items"
              title="Saved"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 4h12v17l-6-4.5L6 21z" />
              </svg>
            </Link>
            <Link
              to="/account"
              className="hidden md:inline-flex items-center h-11 px-3 text-[14px] font-medium text-muted-foreground hover:text-foreground whitespace-nowrap hover:bg-muted transition-colors"
            >
              {accountLabel}
            </Link>
            <Link
              to="/newsletter"
              className="hidden xl:inline-flex items-center h-10 px-5 ml-2 bg-accent text-[14px] font-semibold text-foreground hover:bg-foreground hover:text-background transition-colors"
            >
              Subscribe
            </Link>
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="pwa-menu-btn lg:hidden grid size-11 place-items-center hover:bg-muted"
              aria-label={mobileOpen ? "Close menu" : "Menu"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
              ) : (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 7h18M3 12h18M3 17h18" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mega menu dropdown */}
        {open && (
          <div
            className="hidden lg:block absolute left-0 right-0 bg-background border-y border-border shadow-[0_24px_40px_-24px_rgba(11,20,36,0.35)]"
            onMouseLeave={() => setOpen(null)}
          >
            <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-12 gap-10">
              {(() => {
                const section = NAV_SECTIONS.find((s) => s.slug === open)!;
                return (
                  <>
                    <div className="col-span-4">
                      <h3 className="text-4xl font-display uppercase leading-none mb-4">
                        {section.label}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-6">{section.blurb}</p>
                      <a
                        href={sectionHref(section.slug)}
                        onClick={() => setOpen(null)}
                        className="link-arrow"
                      >
                        See all {section.label}
                      </a>
                    </div>
                    <div className="col-span-8 grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3">
                      {section.subs.map((sub) => {
                        const customPath = FESTIVAL_PATHS[sub.slug];
                        if (customPath) {
                          return (
                            <Link
                              key={sub.slug}
                              to={customPath}
                              onClick={() => setOpen(null)}
                              className="group flex items-baseline justify-between border-b border-foreground/10 py-3 hover:border-foreground"
                            >
                              <span className="text-[15px] font-medium">{sub.label}</span>
                              <span className="text-[10px] font-mono uppercase text-accent group-hover:translate-x-0.5 transition-transform">
                                →
                              </span>
                            </Link>
                          );
                        }
                        const hasTaxonomy = Boolean(findTaxonomy(sub.slug));
                        return (
                          <Link
                            key={sub.slug}
                            to={hasTaxonomy ? "/$taxonomy" : "/c/$section/$sub"}
                            params={
                              hasTaxonomy
                                ? { taxonomy: sub.slug }
                                : { section: section.slug, sub: sub.slug }
                            }
                            onClick={() => setOpen(null)}
                            className="group flex items-baseline justify-between border-b border-foreground/10 py-3 hover:border-foreground"
                          >
                            <span className="text-[15px] font-medium">{sub.label}</span>
                            <span className="text-[10px] font-mono uppercase text-muted-foreground group-hover:text-accent">
                              →
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-foreground/10 bg-background h-[calc(100dvh-68px)] overflow-y-auto overscroll-contain pb-28">
            <div className="px-4 py-3 space-y-2">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-xl font-bold tracking-tight"
              >
                Home
              </Link>
              {NAV_SECTIONS.map((s) => (
                <div key={s.slug} className="border-t border-foreground/10 pt-3">
                  <a
                    href={sectionHref(s.slug)}
                    onClick={() => setMobileOpen(false)}
                    className="block py-2 text-xl font-bold tracking-tight"
                  >
                    {s.label}
                  </a>
                  <div className="grid grid-cols-2 gap-x-4 pb-2">
                    {s.subs.map((sub) => {
                      const customPath = FESTIVAL_PATHS[sub.slug];
                      if (customPath) {
                        return (
                          <Link
                            key={sub.slug}
                            to={customPath}
                            onClick={() => setMobileOpen(false)}
                            className="text-base py-2.5"
                          >
                            {sub.label}
                          </Link>
                        );
                      }
                      const hasTaxonomy = Boolean(findTaxonomy(sub.slug));
                      return (
                        <Link
                          key={sub.slug}
                          to={hasTaxonomy ? "/$taxonomy" : "/c/$section/$sub"}
                          params={
                            hasTaxonomy
                              ? { taxonomy: sub.slug }
                              : { section: s.slug, sub: sub.slug }
                          }
                          onClick={() => setMobileOpen(false)}
                          className="text-base py-2.5"
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              <Link
                to="/$taxonomy"
                params={{ taxonomy: "guides" }}
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-xl font-bold tracking-tight border-t border-foreground/10 pt-4"
              >
                Guides
              </Link>
              <Link
                to="/account"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-xl font-bold tracking-tight"
              >
                {accountLabel}
              </Link>
              <Link
                to="/saved"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-xl font-bold tracking-tight"
              >
                Saved
              </Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  setCmdOpen(true);
                }}
                className="block w-full py-2.5 text-xl font-bold tracking-tight text-left"
              >
                Search
              </button>
            </div>
          </div>
        )}
      </nav>
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      <BottomNav />
      <PullToRefresh />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <BackToTop />
      <PwaEnhancements />
    </div>
  );
}

const SOCIAL_LABELS: Record<string, string> = {
  social_facebook: "Facebook",
  social_instagram: "Instagram",
  social_twitter: "X",
  social_tiktok: "TikTok",
  social_youtube: "YouTube",
};

function Footer() {
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeError, setSubscribeError] = useState("");
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>({});

  useEffect(() => {
    getSettingsOnce()
      .then((s) => setSocialLinks(s))
      .catch(() => {});
  }, []);

  const handleSubscribe = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email") || "");
    const segments = formData
      .getAll("segments")
      .filter((segment): segment is "events" | "offers" | "businesses" =>
        ["events", "offers", "businesses"].includes(String(segment)),
      );
    if (!email || subscribing) return;
    setSubscribing(true);
    setSubscribeError("");
    try {
      await subscribeNewsletter({ data: { email, segments } });
      setSubscribed(true);
      void import("@/lib/store")
        .then(({ setState }) => {
          setState((s) => ({ ...s, newsletter: [...s.newsletter, email] }), { persist: false });
        })
        .catch(() => {});
    } catch {
      setSubscribeError("We couldn't subscribe you. Please try again.");
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <footer className="on-dark bg-[#0B1424] text-white border-t-4 border-accent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-12 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-12 gap-x-6 gap-y-8">
        <div className="col-span-2 md:col-span-3 xl:col-span-3">
          <Link to="/" aria-label="HU NOW home" className="inline-block mb-3">
            <img
              src="/hunow-logo.svg"
              alt="HU NOW"
              width={940}
              height={475}
              loading="lazy"
              className="w-36 h-auto"
            />
          </Link>
          <p className="text-white/80 text-sm max-w-sm xl:max-w-[28ch] leading-relaxed">
            HU NOW is an independent publication covering food, live culture, and neighbourhood life across Kingston upon Hull &amp; East Yorkshire.
          </p>
          <p className="mt-2 font-mono text-[11px] text-white/50">
            Independent &amp; local · Published in Hull
          </p>
          <a
            href="mailto:hello@hunow.co.uk"
            className="inline-block mt-3 text-sm text-white/80 hover:text-white underline underline-offset-4"
          >
            hello@hunow.co.uk
          </a>
        </div>
        {/* Explore */}
        <div className="xl:col-span-2">
          <h2 className="text-sm font-semibold text-white mb-3">Explore</h2>
          <ul className="space-y-2.5 text-[15px] text-white/70">
            <li>
              <Link to="/whats-on" className="hover:text-white transition-colors">
                What's On
              </Link>
            </li>
            <li>
              <Link
                to="/$taxonomy"
                params={{ taxonomy: "guides" }}
                className="hover:text-white transition-colors"
              >
                Guides
              </Link>
            </li>
            <li>
              <Link to="/stories" className="hover:text-white transition-colors">
                Stories
              </Link>
            </li>
            <li>
              <Link to="/open-now" className="hover:text-white transition-colors">
                Open Now
              </Link>
            </li>
          </ul>
        </div>

        {/* Categories */}
        <div className="xl:col-span-2">
          <h2 className="text-sm font-semibold text-white mb-3">Food & Drink</h2>
          <ul className="space-y-2.5 text-[15px] text-white/70">
            <li>
              <Link
                to="/c/$section"
                params={{ section: "food-and-drink" }}
                className="hover:text-white transition-colors"
              >
                Restaurants
              </Link>
            </li>
            <li>
              <Link
                to="/c/$section/$sub"
                params={{ section: "food-and-drink", sub: "bars" }}
                className="hover:text-white transition-colors"
              >
                Bars & Pubs
              </Link>
            </li>
            <li>
              <Link
                to="/c/$section/$sub"
                params={{ section: "food-and-drink", sub: "takeaways" }}
                className="hover:text-white transition-colors"
              >
                Takeaways
              </Link>
            </li>
            <li>
              <Link
                to="/c/$section/$sub"
                params={{ section: "things-to-do", sub: "days-out" }}
                className="hover:text-white transition-colors"
              >
                Days Out
              </Link>
            </li>
            <li>
              <Link
                to="/c/$section/$sub"
                params={{ section: "community", sub: "family" }}
                className="hover:text-white transition-colors"
              >
                Family
              </Link>
            </li>
          </ul>
        </div>

        {/* HU NOW */}
        <div className="xl:col-span-2">
          <h2 className="text-sm font-semibold text-white mb-3">HU NOW</h2>
          <ul className="space-y-2.5 text-[15px] text-white/70">
            <li>
              <Link to="/contact" className="hover:text-white transition-colors">
                Contact us
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-white transition-colors">
                Send a news tip
              </Link>
            </li>
            <li>
              <Link to="/submit" className="hover:text-white transition-colors">
                Submit an event
              </Link>
            </li>
            <li>
              <Link to="/advertise" className="hover:text-white transition-colors">
                Advertise
              </Link>
            </li>
            <li>
              <Link to="/saved" className="hover:text-white transition-colors">
                Saved
              </Link>
            </li>
          </ul>
        </div>

        {/* Newsletter */}
        <div className="col-span-2 md:col-span-3 xl:col-span-3 md:max-w-md">
          <h2 className="text-sm font-semibold text-white mb-3">Hull in your inbox</h2>
          <p className="text-sm text-white/75 mb-4 leading-relaxed">
            Events, food guides and local finds. Every Thursday.
          </p>
          {subscribed ? (
            <p className="text-sm font-bold text-accent" role="status">
              Thanks — see you Thursday.
            </p>
          ) : (
            <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Your email address
              </label>
              <input
                id="footer-newsletter-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="your@email.com"
                className="min-w-0 bg-white/5 border border-white/30 px-3 py-3 text-[15px] text-white placeholder:text-white/60 focus:outline-2 focus:outline-accent focus:outline-offset-2"
              />
              <fieldset className="flex flex-wrap gap-x-3 gap-y-1 py-1">
                <legend className="sr-only">Newsletter preferences</legend>
                {[
                  ["events", "What's On"],
                  ["offers", "Offers"],
                  ["businesses", "Business"],
                ].map(([value, label]) => (
                  <label
                    key={value}
                    className="flex min-h-9 items-center gap-2 text-xs text-white/80"
                  >
                    <input
                      type="checkbox"
                      name="segments"
                      value={value}
                      defaultChecked={value !== "businesses"}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              {subscribeError && (
                <p className="text-sm text-white" role="alert">
                  {subscribeError}
                </p>
              )}
              <button
                type="submit"
                className="btn-accent disabled:opacity-60"
                disabled={subscribing}
              >
                {subscribing ? "Subscribing…" : "Subscribe"}
              </button>
            </form>
          )}
          <Link
            to="/newsletter"
            className="inline-block mt-3 text-xs text-white/70 hover:text-white underline underline-offset-4"
          >
            Newsletter archive & details
          </Link>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-5 flex flex-col md:flex-row flex-wrap items-start md:items-center justify-between gap-4">
          <p className="text-xs text-white/70">© {new Date().getFullYear()} HU NOW</p>
          {/* Social links */}
          {Object.entries(SOCIAL_LABELS).some(([key]) => socialLinks[key]) && (
            <div className="flex gap-5 text-[10px] font-bold uppercase tracking-widest text-white/70">
              {Object.entries(SOCIAL_LABELS).map(([key, label]) =>
                socialLinks[key] ? (
                  <a
                    key={key}
                    href={socialLinks[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white transition-colors"
                  >
                    {label}
                  </a>
                ) : null,
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-4 text-xs text-white/70">
              <a href="/privacy" className="hover:text-white transition-colors">
                Privacy
              </a>
              <a href="/terms" className="hover:text-white transition-colors">
                Terms
              </a>
            </div>
            <a
              href="https://www.shroweb.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-white/60 hover:text-white transition-colors"
            >
              Web development by Shro Web
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Appears after a screen or so of scrolling; sits above the mobile tab bar */
function BackToTop() {
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  visibleRef.current = visible;
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      // On phones the button would sit on top of content, so it only appears when scrolling back up
      const isPhone = window.innerWidth < 768;
      setVisible(y > 900 && (!isPhone || y < lastY - 4 || (y <= lastY && visibleRef.current)));
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Back to top"
      className={`fixed right-4 bottom-24 md:bottom-6 z-40 flex h-11 w-11 items-center justify-center bg-foreground text-background border border-white/15 shadow-lg transition-all duration-200 hover:bg-accent hover:text-foreground ${
        visible ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
      >
        <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
