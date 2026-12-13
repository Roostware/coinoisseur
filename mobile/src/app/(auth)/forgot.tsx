import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, ErrorText, Field, Muted } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { forgotPassword, resetPassword } from "@/lib/authApi";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
      {done ? (
        <>
          <Muted>Your password has been changed. You can sign in with it now.</Muted>
          <Button label="Back to sign in" onPress={() => router.back()} />
        </>
      ) : !sent ? (
        <>
          <Muted>Enter your email and we&apos;ll send you a code to set a new password.</Muted>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          {error && <ErrorText>{error}</ErrorText>}
          <Button label="Send code" busy={busy} disabled={!email.trim()} onPress={() => run(async () => { await forgotPassword(email.trim()); setSent(true); })} />
        </>
      ) : (
        <>
          <Muted>If that address has an account, a 6-digit code is on its way.</Muted>
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
          <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
          {error && <ErrorText>{error}</ErrorText>}
          <Button
            label="Set new password"
            busy={busy}
            disabled={code.length !== 6 || !password}
            onPress={() => run(async () => { await resetPassword({ email: email.trim(), code, password }); setDone(true); })}
          />
        </>
      )}
    </ScrollView>
  );
}
