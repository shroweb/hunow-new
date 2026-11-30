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
            text: s.header_ticker_text || "Hull Fair: 9–17 October on Walton Street · Humber High Tide: 18:42 · Weather: 14°C Overcast",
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
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:bg-foreground focus:text-background focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:uppercase focus:tracking-widest"
      >
        Skip to content
      </a>

      <nav
        className="pwa-nav sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b-2 border-foreground"
        onMouseLeave={() => setOpen(null)}
      >
        {/* Top utility row */}
        <div className="max-w-7xl mx-auto px-4 py-3 flex justify-between items-center gap-4">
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
              className="h-11 md:h-14 w-auto"
            />
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCmdOpen(true)}
              className="hidden sm:flex items-center gap-2 px-3 py-2 border-2 border-foreground/40 hover:border-foreground bg-background text-foreground/60 hover:text-foreground transition-colors w-[260px]"
              aria-label="Open search (Cmd K)"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <span className="text-xs font-bold uppercase tracking-widest flex-1 text-left">
                Search…
              </span>
              <kbd className="hidden md:inline-block text-[9px] font-mono border border-foreground/30 px-1.5 py-0.5 rounded">
                ⌘K
              </kbd>
            </button>
            <button
              onClick={() => setCmdOpen(true)}
              className="sm:hidden p-2 border-2 border-foreground/40 hover:border-foreground"
              aria-label="Search"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </button>
            <Link
              to="/saved"
              className="hidden sm:flex items-center justify-center w-9 h-9 border-2 border-foreground/40 hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
              aria-label="Saved items"
              title="Saved"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </Link>
            <Link
              to="/submit"
              className="hidden md:inline-block px-4 py-2 border-2 border-foreground text-xs font-bold uppercase tracking-wider hover:bg-foreground hover:text-background transition-colors"
            >
              Submit
            </Link>
            <Link
              to="/account"
              className="hidden md:inline-block px-[18px] py-[9px] bg-foreground text-background text-xs font-bold uppercase tracking-wider hover:bg-accent transition-colors"
            >
              {accountLabel}
            </Link>
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="pwa-menu-btn lg:hidden px-3 py-2 border-2 border-foreground text-xs font-bold uppercase"
              aria-label="Menu"
            >
              Menu
            </button>
          </div>
        </div>

        {/* Main nav row */}
        <div className="hidden lg:block border-t border-foreground/15">
          <div className="max-w-7xl mx-auto px-4">
            <div className="-mx-4 flex items-stretch justify-start gap-1 text-xs font-bold uppercase tracking-widest">
              <Link
                to="/"
                className={`whitespace-nowrap px-4 py-3 border-b-2 transition-colors ${pathname === "/" ? "border-accent text-accent" : "border-transparent hover:text-accent"}`}
                onMouseEnter={() => setOpen(null)}
              >
                Home
              </Link>
              {NAV_SECTIONS.map((s) => {
                const href = sectionHref(s.slug);
                const active =
                  pathname === href || pathname.startsWith(`/c/${s.slug}`) || open === s.slug;
                const fixtureActive =
                  s.slug === "whats-on" &&
                  ["/hull-city-fixtures", "/hull-fc-fixtures", "/hull-kr-fixtures"].includes(
                    pathname,
                  );
                return (
                  <div key={s.slug} onMouseEnter={() => setOpen(s.slug)} className="relative">
                    <a
                      href={href}
                      className={`whitespace-nowrap flex items-center gap-1.5 px-4 py-3 border-b-2 transition-colors ${active || fixtureActive ? "border-accent text-accent" : "border-transparent hover:text-accent"}`}
                    >
                      {s.label}
                      <svg
                        width="9"
                        height="9"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </a>
                  </div>
                );
              })}
              <Link
                to="/$taxonomy"
                params={{ taxonomy: "guides" }}
                className={`whitespace-nowrap px-4 py-3 border-b-2 transition-colors ${pathname === "/guides" ? "border-accent text-accent" : "border-transparent hover:text-accent"}`}
                onMouseEnter={() => setOpen(null)}
              >
                Guides
              </Link>
              <Link
                to="/stories"
                className={`whitespace-nowrap px-4 py-3 border-b-2 transition-colors ${pathname.startsWith("/stories") ? "border-accent text-accent" : "border-transparent hover:text-accent"}`}
                onMouseEnter={() => setOpen(null)}
              >
                Stories
              </Link>
            </div>
          </div>
        </div>

        {/* Mega menu dropdown */}
        {open && (
          <div
            className="hidden lg:block absolute left-0 right-0 bg-background border-b-2 border-foreground shadow-xl"
            onMouseLeave={() => setOpen(null)}
          >
            <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-12 gap-8">
              {(() => {
                const section = NAV_SECTIONS.find((s) => s.slug === open)!;
                return (
                  <>
                    <div className="col-span-4">
                      <div className="text-[10px] font-mono uppercase text-accent mb-3">
                        Section
                      </div>
                      <h3 className="text-4xl font-display uppercase leading-none mb-4">
                        {section.label}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-6">{section.blurb}</p>
                      <a
                        href={sectionHref(section.slug)}
                        onClick={() => setOpen(null)}
                        className="inline-block text-[10px] font-bold uppercase tracking-widest border-b-2 border-foreground pb-1 hover:text-accent hover:border-accent"
                      >
                        See all {section.label} →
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
                              className="group flex items-baseline justify-between border-b border-accent/40 py-2 text-accent font-bold hover:border-accent"
                            >
                              <span className="font-bold">{sub.label}</span>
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
                            className="group flex items-baseline justify-between border-b border-foreground/10 py-2 hover:border-accent"
                          >
                            <span className="font-bold">{sub.label}</span>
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
          <div className="lg:hidden border-t border-foreground/10 bg-background h-[calc(100dvh-3.75rem)] overflow-y-auto overscroll-contain pb-28">
            <div className="px-4 py-3 space-y-2">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-sm font-bold uppercase tracking-widest"
              >
                Home
              </Link>
              {NAV_SECTIONS.map((s) => (
                <div key={s.slug} className="border-t border-foreground/10 pt-3">
                  <a
                    href={sectionHref(s.slug)}
                    onClick={() => setMobileOpen(false)}
                    className="block py-2 text-sm font-bold uppercase tracking-widest text-accent mb-1"
                  >
                    {s.label}
                  </a>
                  <div className="grid grid-cols-2 gap-x-4 pl-2">
                    {s.subs.map((sub) => {
                      const customPath = FESTIVAL_PATHS[sub.slug];
                      if (customPath) {
                        return (
                          <Link
                            key={sub.slug}
                            to={customPath}
                            onClick={() => setMobileOpen(false)}
                            className="text-[15px] py-2.5 font-bold text-accent"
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
                          className="text-[15px] py-2.5"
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
                className="block py-2.5 text-sm font-bold uppercase tracking-widest border-t border-foreground/10 pt-4"
              >
                Guides
              </Link>
              <Link
                to="/account"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-sm font-bold uppercase tracking-widest"
              >
                {accountLabel}
              </Link>
              <Link
                to="/saved"
                onClick={() => setMobileOpen(false)}
                className="block py-2.5 text-sm font-bold uppercase tracking-widest"
              >
                ★ Saved
              </Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  setCmdOpen(true);
                }}
                className="block w-full py-2.5 text-sm font-bold uppercase tracking-widest text-left"
              >
                Search…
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
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>({});

  useEffect(() => {
    getSettingsOnce()
      .then((s) => setSocialLinks(s))
      .catch(() => {});
  }, []);

  const handleSubscribe = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email") || "");
    const segments = formData
      .getAll("segments")
      .filter((segment): segment is "events" | "offers" | "businesses" =>
        ["events", "offers", "businesses"].includes(String(segment)),
      );
    if (!email) return;
    void subscribeNewsletter({ data: { email, segments } }).catch(() => {});
    import("@/lib/store").then(({ setState }) => {
      setState((s) => ({ ...s, newsletter: [...s.newsletter, email] }), { persist: false });
    });
    setSubscribed(true);
  };

  return (
    <footer className="bg-foreground text-background border-t border-white/10">
      {/* Editorial masthead */}
      <div className="max-w-7xl mx-auto px-4 pt-14 pb-10 border-b border-white/10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <img
              src="/hunow-logo.svg"
              alt="HU NOW"
              width={940}
              height={475}
              loading="lazy"
              className="h-28 md:h-40 w-auto mb-5"
            />
            <p className="text-white/70 text-sm max-w-md leading-relaxed">
              An independent guide to Hull — events, food, culture and the city's best independent
              businesses.
            </p>
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-white/55 leading-loose shrink-0 text-right">
            <div>Hull, East Yorkshire</div>
            <div>England, HU1</div>
            <div className="mt-1 text-white/45">Independent since 2024</div>
          </div>
        </div>
      </div>
      {/* Main grid */}
      <div className="max-w-7xl mx-auto px-4 pt-12 pb-12 grid grid-cols-2 md:grid-cols-4 gap-10 border-b border-white/10">
        {/* Explore */}
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-white/70 mb-5">
            Explore
          </div>
          <ul className="space-y-3 text-sm font-medium text-white/70">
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
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-white/70 mb-5">
            Food & Drink
          </div>
          <ul className="space-y-3 text-sm font-medium text-white/70">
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
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-white/70 mb-5">
            HU NOW
          </div>
          <ul className="space-y-3 text-sm font-medium text-white/70">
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
        <div className="col-span-2 md:col-span-1">
          <div className="font-mono text-[10px] uppercase tracking-widest text-white/70 mb-5">
            Newsletter
          </div>
          <p className="text-sm text-white/60 mb-5 leading-relaxed">
            The best events, food guides and hidden gems. Every Thursday.
          </p>
          <Link
            to="/newsletter"
            className="block text-[10px] font-bold uppercase tracking-widest text-white/70 hover:text-white transition-colors mb-4"
          >
            Archive & more info →
          </Link>
          {subscribed ? (
            <p className="text-sm font-bold text-accent">Thanks — see you Thursday.</p>
          ) : (
            <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
              <input
                name="email"
                type="email"
                required
                placeholder="your@email.com"
                className="bg-white/10 border border-white/20 px-4 py-3 font-mono text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-white/50"
              />
              <fieldset className="grid gap-2 py-1">
                <legend className="sr-only">Newsletter preferences</legend>
                {[
                  ["events", "What's On"],
                  ["offers", "Offers"],
                  ["businesses", "Business"],
                ].map(([value, label]) => (
                  <label
                    key={value}
                    className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white/60"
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
              <button className="bg-accent text-foreground px-4 py-3 font-bold uppercase tracking-widest text-xs hover:bg-white transition-colors">
                Subscribe
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Bottom bar */}
      <div className="max-w-7xl mx-auto px-4 py-8 pb-24 md:pb-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <p className="text-sm text-white/70">© {new Date().getFullYear()} HU NOW</p>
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
          <div className="flex gap-6 text-[10px] font-bold uppercase tracking-widest text-white/60">
            <a href="mailto:hello@hunow.co.uk" className="hover:text-white/60 transition-colors">
              hello@hunow.co.uk
            </a>
            <a href="/privacy" className="hover:text-white/60 transition-colors">
              Privacy
            </a>
            <a href="/terms" className="hover:text-white/60 transition-colors">
              Terms
            </a>
          </div>
          <a
            href="https://www.shroweb.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-mono text-white/55 hover:text-white/50 transition-colors"
          >
            Web development by Shro Web
          </a>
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
      onClick={() => window.scrollTo({ top: 0 })}
      aria-label="Back to top"
      className={`fixed right-4 bottom-24 md:bottom-6 z-40 flex h-11 w-11 items-center justify-center border-2 border-foreground bg-background text-foreground shadow-lg transition-all duration-200 hover:bg-foreground hover:text-background ${
        visible ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
