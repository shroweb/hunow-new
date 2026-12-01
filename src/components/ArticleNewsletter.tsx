import { useId, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { subscribeNewsletter } from "@/lib/public.functions";

/**
 * Newsletter sign-up for articles. "sidebar" stays in view beside the text on wide screens;
 * "inline" sits after the article on phones and tablets, where there is no room for a column.
 */
export function ArticleNewsletter({ variant }: { variant: "sidebar" | "inline" }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email || status === "sending") return;
    setStatus("sending");
    try {
      await subscribeNewsletter({ data: { email, segments: ["events"] } });
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`no-print on-dark bg-[#0B1424] text-white border-t-4 border-accent p-6 ${variant === "inline" ? "my-10 sm:p-8" : ""}`}
    >
      <img
        src="/hunow-logo.svg"
        alt="HU NOW"
        width={940}
        height={475}
        loading="lazy"
        className="mb-4 h-14 w-auto"
      />
      <h2 id={`${id}-title`} className="text-2xl font-bold leading-tight">
        Hull in your inbox
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-white/80">
        Events, food guides and local finds. Every Thursday.
      </p>
      {status === "done" ? (
        <p role="status" className="mt-4 font-semibold text-accent">
          You're on the list. See you Thursday.
        </p>
      ) : (
        <form
          onSubmit={onSubmit}
          className={`mt-4 flex flex-col gap-2 ${variant === "inline" ? "sm:flex-row" : ""}`}
        >
          <label htmlFor={`${id}-email`} className="sr-only">
            Your email address
          </label>
          <input
            id={`${id}-email`}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="min-w-0 flex-1 bg-white/5 border border-white/30 px-3 py-3 text-base text-white placeholder:text-white/60 focus:outline-2 focus:outline-accent focus:outline-offset-2"
          />
          <button
            type="submit"
            disabled={status === "sending"}
            className="btn-accent justify-center disabled:opacity-60"
          >
            {status === "sending" ? "Subscribing…" : "Subscribe"}
          </button>
        </form>
      )}
      {status === "error" && (
        <p role="alert" className="mt-3 text-sm text-white">
          We couldn't subscribe you. Please try again.
        </p>
      )}
      <p className="mt-3 text-xs text-white/70">
        Unsubscribe any time.{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          Privacy policy
        </Link>
      </p>
    </section>
  );
}

/** The article column, with the newsletter beside it where there is room. */
export function ArticleColumns({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-5 lg:grid lg:grid-cols-[minmax(0,680px)_280px] lg:justify-center lg:gap-12 xl:gap-16">
      <div className="max-w-[680px] w-full mx-auto py-10 md:py-14 lg:mx-0">{children}</div>
      <aside aria-label="Newsletter" className="hidden lg:block py-14">
        <div className="sticky top-28">
          <ArticleNewsletter variant="sidebar" />
        </div>
      </aside>
    </div>
  );
}
