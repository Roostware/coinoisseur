"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { IdentityProvider } from "../../shared/types";
import { loginUrl } from "@/lib/api";
import { useMe } from "@/lib/hooks";

const PROVIDERS: Array<{ id: IdentityProvider; label: string }> = [
  { id: "Google", label: "Continue with Google" },
  { id: "SignInWithApple", label: "Continue with Apple" },
  { id: "Microsoft", label: "Continue with Microsoft" },
];

const AUTH_ERRORS: Record<string, string> = {
  invalid_state: "Your sign-in link expired. Please try again.",
  expired: "Your sign-in link expired. Please try again.",
  signin_failed: "We couldn't sign you in. Please try again.",
  access_denied: "Sign-in was cancelled.",
};

const button =
  "flex h-11 w-full items-center justify-center rounded-lg border border-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900";

export function SignIn() {
  const params = useSearchParams();
  const { user, isLoading } = useMe();
  const authError = params.get("authError");

  if (isLoading) return <div className="mt-8 h-56" />;
  if (user) {
    return (
      <div className="mt-8">
        <p className="text-sm">Signed in as {user.name ?? user.email}.</p>
        <Link
          href="/dashboard/"
          className="mt-4 flex h-11 items-center justify-center rounded-lg bg-zinc-900 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Go to your dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-col gap-3">
      {authError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {AUTH_ERRORS[authError] ?? "Sign-in failed. Please try again."}
        </p>
      )}
      {/* Plain links (not fetch): sign-in is a full-page redirect through Cognito. */}
      {PROVIDERS.map((p) => (
        <a key={p.id} href={loginUrl(p.id)} className={button}>
          {p.label}
        </a>
      ))}
      <div className="my-2 flex items-center gap-3 text-xs text-zinc-400">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        or
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <a
        href={loginUrl()}
        className="flex h-11 w-full items-center justify-center rounded-lg bg-zinc-900 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
      >
        Sign in with email
      </a>
      <a href={loginUrl(undefined, "signup")} className="text-center text-sm text-zinc-600 underline dark:text-zinc-400">
        Create an account
      </a>
    </div>
  );
}
