import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import useSWR from "swr";
import type { AuthConfig, SignInResult } from "../../../../shared/types";
import { Button, ErrorText, Field, Muted } from "@/components/ui";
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
        if (res.status === "mfa") {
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
  const google = () =>
    run(async () => {
      const token = await signInWithGoogle();
      return token ? { token } : null;
    });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", marginBottom: 8 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.onGold, fontSize: 28, fontWeight: "700" }}>C</Text>
            </View>
            <Text style={{ color: colors.ink, fontSize: 26, fontWeight: "700", marginTop: 12 }}>Coinoisseur</Text>
            <Muted>Scan receipts. Stay on budget.</Muted>
          </View>

          {!API_ORIGIN && <ErrorText>This build has no server address. Set EXPO_PUBLIC_API_ORIGIN in mobile/.env and rebuild.</ErrorText>}

          {step.kind === "password" && (
            <>
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submitPassword} />
              <Pressable onPress={() => router.push("/forgot")} hitSlop={8} style={{ alignSelf: "flex-end" }}>
                <Text style={{ color: colors.gold }}>Forgot password?</Text>
              </Pressable>
              {error && <ErrorText>{error}</ErrorText>}
              <Button label="Sign in" onPress={submitPassword} busy={busy} disabled={!email.trim() || !password} />
              {config?.providers.includes("Google") && (
                <>
                  <Muted style={{ textAlign: "center" }}>or</Muted>
                  <Button label="Continue with Google" variant="secondary" onPress={google} disabled={busy} />
                </>
              )}
              <Pressable onPress={() => void WebBrowser.openBrowserAsync(`${API_ORIGIN}/signup/`)} hitSlop={8} style={{ alignSelf: "center", marginTop: 8 }}>
                <Text style={{ color: colors.inkSecondary }}>
                  New here? <Text style={{ color: colors.gold }}>Create an account</Text>
                </Text>
              </Pressable>
            </>
          )}

          {step.kind === "mfa" && (
            <>
              <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>Two-step verification</Text>
              <Muted>Enter the 6-digit code from your authenticator app.</Muted>
              <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={submitMfa} />
              {error && <ErrorText>{error}</ErrorText>}
              <Button label="Verify" onPress={submitMfa} busy={busy} disabled={code.length !== 6} />
              <Button label="Back" variant="secondary" onPress={() => { setStep({ kind: "password" }); setError(null); }} />
            </>
          )}

          {step.kind === "verify" && (
            <>
              <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>Verify your email</Text>
              <Muted>We sent a 6-digit code{step.destination ? ` to ${step.destination}` : ""}. Enter it to finish setting up your account.</Muted>
              <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={submitVerify} />
              {error && <ErrorText>{error}</ErrorText>}
              {message && <Muted>{message}</Muted>}
              <Button label="Verify and sign in" onPress={submitVerify} busy={busy} disabled={code.length !== 6} />
              <Button
                label="Send a new code"
                variant="secondary"
                disabled={busy}
                onPress={() =>
                  run(async () => {
                    await resendCode(email.trim());
                    setMessage("A new code is on its way.");
                  })
                }
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
