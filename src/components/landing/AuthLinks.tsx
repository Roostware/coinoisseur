"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loginUrl } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { ArrowRightIcon } from "./Icons";

/**
 * Call-to-action buttons that follow the session: signed-out visitors get
 * "Get started" / "Sign in" (plain links, because sign-in is a full-page redirect
 * through Cognito); signed-in visitors get a way back to their dashboard.
 * While the session check is in flight we render the signed-out buttons so the
 * layout never shifts.
 */
export function AuthLinks({ variant }: { variant: "nav" | "hero" }) {
  const { user } = useMe();

  if (user) {
    return (
      <Link href="/dashboard/" className="mg-btn mg-btn-primary">
        Open dashboard
        <ArrowRightIcon size={16} />
      </Link>
    );
  }

  if (variant === "nav") {
    return (
      <div className="flex items-center gap-2">
        <a href={loginUrl()} className="mg-btn mg-btn-quiet hidden sm:inline-flex">
          Sign in
        </a>
        <a href={loginUrl(undefined, "signup")} className="mg-btn mg-btn-primary">
          Get started
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <a href={loginUrl(undefined, "signup")} className="mg-btn mg-btn-primary">
        Get started
        <ArrowRightIcon size={16} />
      </a>
      <a href={loginUrl()} className="mg-btn mg-btn-ghost">
        Sign in
      </a>
    </div>
  );
}

const AUTH_ERRORS: Record<string, string> = {
  invalid_state: "Your sign-in link expired. Please try again.",
  expired: "Your sign-in link expired. Please try again.",
  signin_failed: "We couldn't sign you in. Please try again.",
  access_denied: "Sign-in was cancelled.",
};

/** Shown when Cognito sends the visitor back with ?authError=... */
export function AuthError() {
  const code = useSearchParams().get("authError");
  if (!code) return null;
  return (
    <p
      role="alert"
      className="mb-6 flex items-center gap-2 rounded-mg-sm border border-mg-border-strong bg-mg-surface px-4 py-3 text-[13px] leading-[18px] text-mg-ink"
    >
      <span className="size-2 shrink-0 rounded-full bg-mg-danger" aria-hidden="true" />
      {AUTH_ERRORS[code] ?? "Sign-in failed. Please try again."}
    </p>
  );
}
