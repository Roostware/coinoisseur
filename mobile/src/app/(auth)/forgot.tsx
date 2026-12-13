import { useState } from "react";
import { View } from "react-native";
import { AuthShell, TextLink, goBack } from "@/components/AuthShell";
import { Alert, Button, Field, PasswordField } from "@/components/ui";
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

  if (done) {
    return (
      <AuthShell title="Password changed" subtitle="You can sign in with your new password now.">
        <Button label="Back to sign in" onPress={goBack} />
      </AuthShell>
    );
  }

  if (!sent) {
    return (
      <AuthShell title="Reset your password" subtitle="Enter your email and we'll send you a code to set a new password.">
        <Alert>{error}</Alert>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Button
          label={busy ? "Sending…" : "Send code"}
          busy={busy}
          disabled={!email.trim()}
          onPress={() =>
            run(async () => {
              await forgotPassword(email.trim());
              setSent(true);
            })
          }
        />
        <View style={{ alignItems: "center" }}>
          <TextLink onPress={goBack}>Back to sign in</TextLink>
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="If an account exists for that email, we sent it a 6-digit code. Enter it with your new password.">
      <Alert>{error}</Alert>
      <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
      <PasswordField
        label="New password"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        hint="At least 12 characters, with an uppercase letter, a lowercase letter and a number."
      />
      <Button
        label={busy ? "Saving…" : "Set new password"}
        busy={busy}
        disabled={code.length !== 6 || !password}
        onPress={() =>
          run(async () => {
            await resetPassword({ email: email.trim(), code, password });
            setDone(true);
          })
        }
      />
    </AuthShell>
  );
}
