import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";

const KEY = "hunow-analytics-consent";
const OPEN_EVENT = "hunow:cookie-settings";

type Choice = "granted" | "denied";

function readChoice(): Choice | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

/** Google Analytics is only requested after someone says yes. */
function loadAnalytics(gaId: string) {
  if (document.getElementById("ga-script")) return;
  const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
  w.dataLayer = w.dataLayer || [];
  // gtag reads the arguments object itself, so this cannot be a rest parameter
  w.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag("js", new Date());
  w.gtag("config", gaId);
  const script = document.createElement("script");
  script.id = "ga-script";
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
  document.head.appendChild(script);
}

function clearAnalyticsCookies() {
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0].trim();
    if (!name.startsWith("_ga")) continue;
    for (const domain of ["", "; domain=.hunow.co.uk", "; domain=www.hunow.co.uk"]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CookieConsent({ gaId }: { gaId?: string }) {
  const [visible, setVisible] = useState(false);
  const isAdmin = useRouterState({ select: (s) => s.location.pathname.startsWith("/admin") });

  useEffect(() => {
    if (!gaId) return;
    const choice = readChoice();
    if (choice === "granted") loadAnalytics(gaId);
    if (!choice) setVisible(true);
    const open = () => setVisible(true);
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, [gaId]);

  const choose = (choice: Choice) => {
    const before = readChoice();
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      /* the choice just lasts for this visit */
    }
    setVisible(false);
    if (choice === "granted" && gaId) loadAnalytics(gaId);
    if (choice === "denied") {
      clearAnalyticsCookies();
      // A script that is already running can only be stopped by loading the page afresh
      if (before === "granted") window.location.reload();
    }
  };

  if (!gaId || !visible || isAdmin) return null;
  return (
    <section
      aria-label="Cookie choices"
      className="site fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[60] border border-foreground/15 bg-card p-4 text-foreground shadow-xl md:inset-x-auto md:bottom-5 md:right-5 md:max-w-sm md:p-5"
    >
      <p className="text-sm leading-relaxed">
        Can we use Google Analytics cookies to see which pages people read?{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="min-h-11 border border-foreground px-4 text-sm font-semibold hover:bg-foreground hover:text-background"
        >
          No thanks
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="min-h-11 border border-foreground px-4 text-sm font-semibold hover:bg-foreground hover:text-background"
        >
          Yes, that's fine
        </button>
      </div>
    </section>
  );
}
