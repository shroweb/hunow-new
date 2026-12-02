import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { acceptListingInvite, getListingInvite } from "@/lib/listing-owners.functions";
import { signOutUser } from "@/lib/auth.functions";

export const Route = createFileRoute("/business/invite/$token")({
  loader: ({ params }) => getListingInvite({ data: { token: params.token } }).catch(() => ({ state: "invalid" as const })),
  head: () => ({
    meta: [
      { title: "Manage your listing — HU NOW" },
      { name: "robots", content: "noindex, nofollow" },
      // The link is a secret: don't pass it on to other sites
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: InvitePage,
});

const field = "w-full border border-foreground/25 bg-white px-4 py-3 text-base focus:border-foreground focus:outline-2 focus:outline-accent";

function InvitePage() {
  const invite = Route.useLoaderData();
  const { token } = Route.useParams();
  const [name, setName] = useState(invite.state === "open" ? invite.name : "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function accept(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      await acceptListingInvite({ data: { token, ...(name ? { name } : {}), ...(password ? { password } : {}) } });
      window.location.assign("/business/listings");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
      setBusy(false);
    }
  }

  let body: React.ReactNode;
  if (invite.state !== "open") {
    const message = {
      invalid: "This invitation link isn't valid. It may have been replaced by a newer one.",
      used: `This invitation has already been used. Sign in to manage ${"listingName" in invite ? invite.listingName : "your listing"}.`,
      expired: "This invitation has expired. Email hello@hunow.co.uk and we'll send a new one.",
    }[invite.state];
    body = (
      <>
        <p className="text-lg">{message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/sign-in" search={{ redirect: "/business/listings" }} className="btn-ink">
            Sign in
          </Link>
          <a href="mailto:hello@hunow.co.uk" className="inline-flex min-h-11 items-center underline underline-offset-4">
            hello@hunow.co.uk
          </a>
        </div>
      </>
    );
  } else if (invite.signedInAs && invite.signedInAs.toLowerCase() === invite.email) {
    body = (
      <>
        <p className="text-lg">You're signed in as {invite.email}. Add {invite.listingName} to your account to start managing it.</p>
        {error && <p role="alert" className="mt-4 font-semibold text-red-700">{error}</p>}
        <button type="button" onClick={() => accept()} disabled={busy} className="btn-accent mt-6 disabled:opacity-60">
          {busy ? "Adding…" : `Manage ${invite.listingName}`}
        </button>
      </>
    );
  } else if (invite.signedInAs) {
    body = (
      <>
        <p className="text-lg">
          This invitation is for <strong>{invite.email}</strong>, but you're signed in as {invite.signedInAs}.
        </p>
        <button
          type="button"
          onClick={() => void signOutUser().then(() => window.location.reload())}
          className="btn-ink mt-6"
        >
          Sign out and continue
        </button>
      </>
    );
  } else if (invite.hasAccount) {
    body = (
      <>
        <p className="text-lg">
          There's already a HU NOW account for <strong>{invite.email}</strong>. Sign in and you'll come back here to add{" "}
          {invite.listingName}.
        </p>
        <Link to="/sign-in" search={{ redirect: `/business/invite/${token}` }} className="btn-accent mt-6 inline-flex">
          Sign in
        </Link>
      </>
    );
  } else {
    body = (
      <form onSubmit={accept} className="max-w-md space-y-5">
        <p className="text-lg">
          Create your free business account to update {invite.listingName}'s details, opening hours and photos.
        </p>
        <div>
          <span className="mb-1 block text-sm font-medium">Email</span>
          <p className="text-base font-semibold">{invite.email}</p>
        </div>
        <div>
          <label htmlFor="invite-name" className="mb-1 block text-sm font-medium">
            Your name
          </label>
          <input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" className={field} />
        </div>
        <div>
          <label htmlFor="invite-password" className="mb-1 block text-sm font-medium">
            Choose a password
          </label>
          <div className="flex gap-2">
            <input
              id="invite-password"
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              aria-describedby="invite-password-hint"
              className={field}
            />
            <button type="button" onClick={() => setShow((v) => !v)} className="shrink-0 border border-foreground/25 px-3 text-sm font-medium">
              {show ? "Hide" : "Show"}
            </button>
          </div>
          <p id="invite-password-hint" className="mt-1 text-sm text-muted-foreground">
            At least 8 characters.
          </p>
        </div>
        {error && <p role="alert" className="font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="btn-accent disabled:opacity-60">
          {busy ? "Creating your account…" : "Create account"}
        </button>
        <p className="text-sm text-muted-foreground">
          By creating an account you agree to our <Link to="/terms" className="underline">terms</Link> and{" "}
          <Link to="/privacy" className="underline">privacy policy</Link>.
        </p>
      </form>
    );
  }

  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-4 py-12 md:py-20">
        <div className="kicker mb-3">For businesses</div>
        <h1 className="text-5xl md:text-7xl font-display uppercase leading-none mb-6">
          {"listingName" in invite && invite.listingName ? `Manage ${invite.listingName}` : "Manage your listing"}
        </h1>
        {body}
      </section>
    </PublicLayout>
  );
}
