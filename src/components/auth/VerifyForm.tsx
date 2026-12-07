"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { mutate } from "swr";
import { confirmSignUp, resendCode, signIn, takeCredentials } from "@/lib/auth";
import { AuthShell } from "./AuthShell";
import { Alert, SubmitButton, TextField } from "./fields";
import { errorMessage, useRedirectIfSignedIn } from "./shared";

export function VerifyForm() {
  useRedirectIfSignedIn();
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const [destination, setDestination] = useState(params.get("to"));
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(params.get("sent") === "1" ? "We sent you a new code." : "");

  if (!email) {
    return (
      <AuthShell title="Check your email">
        <p className="text-[14px] leading-5 text-mg-ink-2">
          This page needs an email address.{" "}
          <Link href="/signup/" className="text-mg-gold hover:underline">
            Start with sign up
          </Link>
          .
        </p>
      </AuthShell>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await confirmSignUp({ email, code });
      // If they just signed up in this tab we still have their password in memory: sign them in.
      const creds = takeCredentials(email);
      if (creds) {
        const res = await signIn(creds).catch(() => null);
        if (res?.status === "signed_in") {
          await mutate("/auth/me");
          router.replace("/dashboard/");
          return;
        }
      }
      router.replace(`/signin/?verified=1&email=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    setInfo("");
    try {
      const res = await resendCode(email);
      setDestination(res.destination);
      setInfo("We sent you a new code.");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <AuthShell
      title="Check your email"
      subtitle={
        <>
          We sent a 6-digit code to <strong className="font-medium text-mg-ink">{destination ?? email}</strong>. Enter it below to verify your
          email.
        </>
      }
    >
      <Alert tone="info">{info}</Alert>
      <Alert>{error}</Alert>
      <form onSubmit={submit} noValidate>
        <TextField
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          autoFocus
          required
        />
        <SubmitButton busy={busy} busyLabel="Verifying…">
          Verify email
        </SubmitButton>
      </form>
      <div className="mt-5 flex items-center justify-between text-[13px] leading-[18px]">
        <button type="button" onClick={resend} className="mg-focus rounded-mg-sm text-mg-gold hover:underline">
          Send a new code
        </button>
        <Link href="/signin/" className="mg-focus rounded-mg-sm text-mg-muted hover:text-mg-ink">
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
