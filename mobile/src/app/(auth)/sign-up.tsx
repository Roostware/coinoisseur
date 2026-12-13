import { useState } from "react";
import { View } from "react-native";
import useSWR from "swr";
import type { AuthConfig } from "../../../../shared/types";
import { AuthShell, Divider, GoogleButton, TextLink, goBack } from "@/components/AuthShell";
import { Alert, Button, Field, PasswordField, Text } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { confirmSignUp, resendCode, signInWithPassword, signUp } from "@/lib/authApi";
import { signInWithGoogle } from "@/lib/google";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";

/** Create an account with email + password (or Google), confirm the emailed code, and land signed in. */
export default function SignUp() {
  const { signIn } = useSession();
  const { data: config } = useSWR<AuthConfig>("/auth/config", { shouldRetryOnError: false });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [destination, setDestination] = useState<string | null | undefined>(undefined); // undefined = not sent yet
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const submit = () =>
    run(async () => {
      const res = await signUp({ email: email.trim(), password, name: name.trim() || undefined });
      setDestination(res.destination);
    });

  const verify = () =>
    run(async () => {
      await confirmSignUp({ email: email.trim(), code });
      const res = await signInWithPassword({ email: email.trim(), password });
      if (res.status === "signed_in" && res.token) await signIn(res.token);
      else setMessage("Your account is ready. Go back and sign in.");
    });

  async function google() {
    setGoogleBusy(true);
    await run(async () => {
      const token = await signInWithGoogle();
      if (token) await signIn(token);
    });
    setGoogleBusy(false);
  }

  if (destination !== undefined) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a 6-digit code${destination ? ` to ${destination}` : ""}. Enter it to finish creating your account.`}>
        <Alert tone="info">{message}</Alert>
        <Alert>{error}</Alert>
        <Field label="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={verify} />
        <Button label="Verify and continue" onPress={verify} busy={busy} disabled={code.length !== 6} />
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
      </AuthShell>
    );
  }

  const hasGoogle = !!config?.providers.includes("Google");
  return (
    <AuthShell title="Create your account" subtitle="Start tracking your spending in a minute.">
      <Alert>{error}</Alert>
      {hasGoogle && <GoogleButton onPress={google} busy={googleBusy} disabled={busy} />}
      {hasGoogle && <Divider>or use your email</Divider>}
      <Field label="Name (optional)" value={name} onChangeText={setName} autoComplete="name" maxLength={100} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <PasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        hint="At least 12 characters, with an uppercase letter, a lowercase letter and a number."
      />
      <Button label={busy && !googleBusy ? "Creating account…" : "Create account"} onPress={submit} busy={busy && !googleBusy} disabled={!email.trim() || !password || googleBusy} />
      <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 4 }}>
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.inkSecondary }}>Already have an account?</Text>
        <TextLink onPress={goBack}>Sign in</TextLink>
      </View>
    </AuthShell>
  );
}
