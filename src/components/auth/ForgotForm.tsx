"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { forgotPassword, resetPassword } from "@/lib/auth";
import { AuthShell } from "./AuthShell";
import { Alert, PasswordField, SubmitButton, TextField } from "./fields";
import { errorMessage, useRedirectIfSignedIn } from "./shared";

export function ForgotForm() {
  useRedirectIfSignedIn();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [step, setStep] = useState<"email" | "reset">("email");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await forgotPassword(email);
      setStep("reset");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await resetPassword({ email, code, password });
      router.replace(`/signin/?reset=1&email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (step === "email") {
    return (
      <AuthShell title="Reset your password" subtitle="Enter your email and we'll send you a code to set a new password.">
        <Alert>{error}</Alert>
        <form onSubmit={sendCode} noValidate>
          <TextField label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <SubmitButton busy={busy} busyLabel="Sending…">
            Send code
          </SubmitButton>
        </form>
        <p className="mt-5 text-center text-[13px] leading-[18px]">
          <Link href="/signin/" className="mg-focus rounded-mg-sm text-mg-gold hover:underline">
            Back to sign in
          </Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="If an account exists for that email, we sent it a 6-digit code. Enter it with your new password.">
      <Alert>{error}</Alert>
      <form onSubmit={reset} noValidate>
        <TextField
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          autoFocus
          required
        />
        <PasswordField
          label="New password"
          autoComplete="new-password"
          hint="At least 12 characters, with an uppercase letter, a lowercase letter and a number."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <SubmitButton busy={busy} busyLabel="Saving…">
          Set new password
        </SubmitButton>
      </form>
      <button type="button" onClick={() => setStep("email")} className="mg-focus mt-4 rounded-mg-sm text-[13px] text-mg-muted hover:text-mg-ink">
        Use a different email
      </button>
    </AuthShell>
  );
}
