"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "swr";
import { signIn, signInMfa, useAuthConfig } from "@/lib/auth";
import { AuthShell } from "./AuthShell";
import { Alert, Divider, PasswordField, SubmitButton, TextField } from "./fields";
import { errorMessage, SocialButtons, useRedirectIfSignedIn } from "./shared";

export function SignInForm() {
  useRedirectIfSignedIn();
  const router = useRouter();
  const params = useSearchParams();
  const { config } = useAuthConfig();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const notice =
    params.get("reset") === "1"
      ? "Your password is updated. Sign in with it."
      : params.get("verified") === "1"
        ? "Your email is verified. Sign in to continue."
        : "";

  async function done() {
    await mutate("/auth/me");
    router.replace("/dashboard/");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = challengeId ? await signInMfa({ challengeId, code }) : await signIn({ email, password });
      if (res.status === "signed_in") return await done();
      if (res.status === "mfa") {
        setChallengeId(res.challengeId);
        setCode("");
      } else {
        router.push(`/verify/?email=${encodeURIComponent(res.email)}&sent=1`);
      }
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      // The code window is over: go back to the password step.
      if ((err as { code?: string }).code === "challenge_expired") setChallengeId(null);
    } finally {
      setBusy(false);
    }
  }

  if (challengeId) {
    return (
      <AuthShell title="Two-step verification" subtitle="Enter the 6-digit code from your authenticator app.">
        <form onSubmit={submit} noValidate>
          <Alert>{error}</Alert>
          <TextField
            label="Authentication code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            autoFocus
            required
          />
          <SubmitButton busy={busy} busyLabel="Checking…">
            Verify and sign in
          </SubmitButton>
        </form>
        <button
          type="button"
          onClick={() => {
            setChallengeId(null);
            setError("");
          }}
          className="mg-focus mt-4 rounded-mg-sm text-[13px] text-mg-muted hover:text-mg-ink"
        >
          Back to sign in
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Sign in" subtitle="Welcome back to Coinoisseur.">
      <Alert tone="info">{notice}</Alert>
      <Alert>{error}</Alert>
      {config ? <SocialButtons providers={config.providers} /> : null}
      {config && config.providers.length > 0 ? <Divider>or use your email</Divider> : null}
      <form onSubmit={submit} noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <PasswordField
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="-mt-2 mb-5 text-right">
          <Link href={`/forgot/${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="mg-focus rounded-mg-sm text-[13px] text-mg-gold hover:underline">
            Forgot password?
          </Link>
        </div>
        <SubmitButton busy={busy} busyLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
      <p className="mt-5 text-center text-[13px] leading-[18px] text-mg-ink-2">
        New here?{" "}
        <Link href="/signup/" className="mg-focus rounded-mg-sm text-mg-gold hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
