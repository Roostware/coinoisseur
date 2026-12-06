"use client";

import Link from "next/link";
import type { IdentityProvider } from "../../shared/types";
import { loginUrl } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { ArrowRightIcon } from "@/components/landing/Icons";

const PROVIDERS: Array<{ id: IdentityProvider; label: string }> = [
  { id: "Google", label: "Continue with Google" },
  { id: "SignInWithApple", label: "Continue with Apple" },
  { id: "Microsoft", label: "Continue with Microsoft" },
];

/** Sign-in card body. Auth errors from the redirect are shown by <AuthError /> on the page. */
export function SignIn() {
  const { user, isLoading } = useMe();

  if (isLoading) return <div className="h-[300px]" aria-hidden="true" />;

  if (user) {
    return (
      <div>
        <p className="text-sm leading-5 text-mg-ink-2">Signed in as {user.name ?? user.email}.</p>
        <Link href="/dashboard/" className="mg-btn mg-btn-primary mt-4 w-full">
          Go to your dashboard
          <ArrowRightIcon size={16} />
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Plain links (not fetch): sign-in is a full-page redirect through Cognito. */}
      {PROVIDERS.map((p) => (
        <a key={p.id} href={loginUrl(p.id)} className="mg-btn mg-btn-ghost w-full">
          {p.label}
        </a>
      ))}
      <div className="my-1 flex items-center gap-3 text-xs leading-[18px] text-mg-muted">
        <span className="h-px flex-1 bg-mg-border-strong" />
        or
        <span className="h-px flex-1 bg-mg-border-strong" />
      </div>
      <a href={loginUrl()} className="mg-btn mg-btn-primary w-full">
        Sign in with email
      </a>
      <a
        href={loginUrl(undefined, "signup")}
        className="mg-focus rounded-mg-sm py-2 text-center text-[13px] leading-[18px] text-mg-ink-2 underline underline-offset-4 hover:text-mg-ink"
      >
        Create an account
      </a>
    </div>
  );
}
