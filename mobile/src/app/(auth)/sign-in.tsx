import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import useSWR from "swr";
import type { AuthConfig, SignInResult } from "../../../../shared/types";
import { AuthShell, Divider, GoogleButton, TextLink } from "@/components/AuthShell";
import { Alert, Button, Field, PasswordField, Text } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { confirmSignUp, resendCode, signInMfa, signInWithPassword } from "@/lib/authApi";
import { API_ORIGIN } from "@/lib/config";
import { signInWithGoogle } from "@/lib/google";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";

type Step = { kind: "password" } | { kind: "mfa"; challengeId: string } | { kind: "verify"; destination: string | null };

export default function SignIn() {
  const { signIn } = useSession();
  const { data: config } = useSWR<AuthConfig>("/auth/config", { shouldRetryOnError: false });
  const [step, setStep] = useState<Step>({ kind: "password" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Runs one step, shows its error, and finishes sign-in when the server returns a token. */
  async function run(action: () => Promise<SignInResult | { token: string } | null | void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await action();
      if (!res) return;
      if ("token" in res && res.token) {
        await signIn(res.token);
      } else if ("status" in res) {
        if (res.status === "signed_in" && res.token) {
          await signIn(res.token);
        } else if (res.status === "mfa") {
          setStep({ kind: "mfa", challengeId: res.challengeId });
          setCode("");
        } else if (res.status === "verify") {
          setStep({ kind: "verify", destination: res.destination });
          setCode("");
        }
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const submitPassword = () => run(() => signInWithPassword({ email: email.trim(), password }));
  const submitMfa = () => run(() => signInMfa({ challengeId: (step as { challengeId: string }).challengeId, code }));
  const submitVerify = () =>
    run(async () => {
      await confirmSignUp({ email: email.trim(), code });
      return signInWithPassword({ email: email.trim(), password });
    });
  async function google() {
    setGoogleBusy(true);
    await run(async () => {
      const token = await signInWithGoogle();
      return token ? { token } : null;
    });
    setGoogleBusy(false);
  }

  if (step.kind === "mfa") {
    return (
      <AuthShell title="Two-step verification" subtitle="Enter the 6-digit code from your authenticator app.">
        <Alert>{error}</Alert>
        <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={submitMfa} />
        <Button label="Verify" onPress={submitMfa} busy={busy} disabled={code.length !== 6} />
        <View style={{ alignItems: "center" }}>
          <TextLink muted onPress={() => { setStep({ kind: "password" }); setError(null); }}>Back to sign in</TextLink>
        </View>
      </AuthShell>
    );
  }

  if (step.kind === "verify") {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a 6-digit code${step.destination ? ` to ${step.destination}` : ""}. Enter it to finish setting up your account.`}>
        <Alert tone="info">{message}</Alert>
        <Alert>{error}</Alert>
        <Field label="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={submitVerify} />
        <Button label="Verify and sign in" onPress={submitVerify} busy={busy} disabled={code.length !== 6} />
        <Button
          label="Send a new code"
          variant="ghost"
          disabled={busy}
          onPress={() =>
            run(async () => {
              await resendCode(email.trim());
              setMessage("A new code is on its way.");
            })
          }
        />
        <View style={{ alignItems: "center" }}>
          <TextLink muted onPress={() => { setStep({ kind: "password" }); setError(null); }}>Back to sign in</TextLink>
        </View>
      </AuthShell>
    );
  }

  const hasGoogle = !!config?.providers.includes("Google");
  return (
    <AuthShell title="Sign in" subtitle="Welcome back to Coinoisseur.">
      {!API_ORIGIN && <Alert>This build has no server address. Set EXPO_PUBLIC_API_ORIGIN in mobile/.env and rebuild.</Alert>}
      <Alert>{error}</Alert>
      {hasGoogle && <GoogleButton onPress={google} busy={googleBusy} disabled={busy} />}
      {hasGoogle && <Divider>or use your email</Divider>}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <View style={{ gap: 6 }}>
        <PasswordField label="Password" value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" onSubmitEditing={submitPassword} />
        <View style={{ alignItems: "flex-end" }}>
          <TextLink onPress={() => router.push("/forgot")}>Forgot password?</TextLink>
        </View>
      </View>
      <Button label={busy && !googleBusy ? "Signing in…" : "Sign in"} onPress={submitPassword} busy={busy && !googleBusy} disabled={!email.trim() || !password || googleBusy} />
      <Text style={{ textAlign: "center", fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>
        New to Coinoisseur?{" "}
        <Text onPress={() => router.push("/sign-up")} style={{ color: colors.gold }}>
          Create an account
        </Text>
      </Text>
    </AuthShell>
  );
}
