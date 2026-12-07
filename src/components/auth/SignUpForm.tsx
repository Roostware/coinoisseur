"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiRequestError } from "@/lib/api";
import { rememberCredentials, signUp, useAuthConfig } from "@/lib/auth";
import { AuthShell } from "./AuthShell";
import { Alert, Divider, PasswordField, SubmitButton, TextField } from "./fields";
import { errorMessage, SocialButtons, useRedirectIfSignedIn } from "./shared";
import { TurnstileWidget } from "./TurnstileWidget";

export function SignUpForm() {
  useRedirectIfSignedIn();
  const router = useRouter();
  const { config, failed } = useAuthConfig();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const emailEnabled = !!config?.turnstileSiteKey;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      setError("Complete the human check to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await signUp({ email, password, name: name.trim() || undefined, turnstileToken: token });
      rememberCredentials(res.email, password);
      router.push(`/verify/?email=${encodeURIComponent(res.email)}${res.destination ? `&to=${encodeURIComponent(res.destination)}` : ""}`);
    } catch (err) {
      setError(errorMessage(err));
      // A Turnstile token works once, so every attempt needs a fresh check.
      setResetKey((k) => k + 1);
      if (err instanceof ApiRequestError && err.code === "user_exists") setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Start tracking your spending in a minute.">
      <Alert>{error || (failed ? "We couldn't load the sign-up options. Refresh the page." : "")}</Alert>
      {config ? <SocialButtons providers={config.providers} /> : null}
      {config && config.providers.length > 0 && emailEnabled ? <Divider>or use your email</Divider> : null}
      {config && !emailEnabled ? (
        <Alert tone="info">Email sign-up isn&apos;t available right now.{config.providers.length ? " Continue with a provider above." : ""}</Alert>
      ) : null}
      {emailEnabled ? (
        <form onSubmit={submit} noValidate>
          <TextField label="Name (optional)" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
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
            label="Password"
            autoComplete="new-password"
            hint="At least 12 characters, with an uppercase letter, a lowercase letter and a number."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <TurnstileWidget siteKey={config!.turnstileSiteKey!} onToken={setToken} onError={setError} resetKey={resetKey} />
          <SubmitButton busy={busy} busyLabel="Creating account…">
            Create account
          </SubmitButton>
        </form>
      ) : null}
      <p className="mt-5 text-center text-[13px] leading-[18px] text-mg-ink-2">
        Already have an account?{" "}
        <Link href="/signin/" className="mg-focus rounded-mg-sm text-mg-gold hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
