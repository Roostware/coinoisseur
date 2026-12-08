"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { IdentityProvider } from "../../../shared/types";
import { loginUrl } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { GoogleButton } from "./GoogleButton";

/** Signed-in visitors have no use for these pages. */
export function useRedirectIfSignedIn() {
  const { user } = useMe();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/dashboard/");
  }, [user, router]);
}

export const errorMessage = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Something went wrong. Try again in a moment.";

const PROVIDER_LABELS: Record<IdentityProvider, string> = {
  Google: "Google",
  SignInWithApple: "Apple",
  Microsoft: "Microsoft",
};

/** One button per social provider that is set up. Social sign-in is a full-page redirect through Cognito. */
export function SocialButtons({ providers }: { providers: IdentityProvider[] }) {
  if (providers.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {providers.map((p) =>
        p === "Google" ? (
          <GoogleButton key={p} href={loginUrl(p)} />
        ) : (
          <a key={p} href={loginUrl(p)} className="mg-btn mg-btn-ghost w-full">
            Continue with {PROVIDER_LABELS[p]}
          </a>
        ),
      )}
    </div>
  );
}
