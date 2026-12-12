import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { AuthField, AuthShell } from "@/components/AuthShell";
import { signInUser } from "@/lib/auth.functions";

function sanitizeRedirect(redirect: unknown): string {
  if (typeof redirect !== "string") return "/account";
  // Only allow relative paths starting with / and no protocol/auth
  if (!redirect.startsWith("/") || redirect.startsWith("//") || /:\/\//.test(redirect)) {
    return "/account";
  }
  return redirect;
}

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: sanitizeRedirect(search.redirect),
  }),
  head: () => ({
    meta: [
      { title: "Sign in — HU NOW" },
      { name: "description", content: "Sign in to your HU NOW account." },
    ],
  }),
  component: SignIn,
});

function SignIn() {
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await signInUser({
        data: {
          email: String(data.get("email") || ""),
          password: String(data.get("password") || ""),
        },
      });
      await router.invalidate();
      window.location.href = redirect;
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <AuthShell eyebrow="Account" title="Sign in">
        <form onSubmit={submit} className="space-y-4">
          <AuthField label="Email" name="email" type="email" autoComplete="email" />
          <AuthField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
          />
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <button
            disabled={submitting}
            className="w-full bg-foreground text-background px-6 py-4 text-xs font-bold uppercase tracking-widest disabled:opacity-50"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <div className="mt-6 flex flex-col gap-2 text-sm text-muted-foreground">
          <p>
            No account yet?{" "}
            <Link to="/sign-up" search={{ redirect }} className="inline-block py-2 font-bold underline">
              Create one
            </Link>
          </p>
          <p>
            <Link to="/forgot-password" className="inline-block py-2 font-bold underline">
              Forgot your password?
            </Link>
          </p>
        </div>
      </AuthShell>
    </PublicLayout>
  );
}
