import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, ErrorText, Field, Muted } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { confirmSignUp, resendCode, signInWithPassword, signUp } from "@/lib/authApi";
import { useSession } from "@/lib/session";

/** Create an account with email + password, confirm the emailed code, and land signed in. */
export default function SignUp() {
  const { signIn } = useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [destination, setDestination] = useState<string | null | undefined>(undefined); // undefined = not sent yet
  const [busy, setBusy] = useState(false);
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

  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
      {destination === undefined ? (
        <>
          <Field label="Name (optional)" value={name} onChangeText={setName} autoComplete="name" maxLength={100} />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
          <Muted>At least 12 characters, with an uppercase letter, a lowercase letter and a number.</Muted>
          {error && <ErrorText>{error}</ErrorText>}
          <Button label="Create account" onPress={submit} busy={busy} disabled={!email.trim() || !password} />
        </>
      ) : (
        <>
          <Muted>We sent a 6-digit code{destination ? ` to ${destination}` : ""}. Enter it to finish creating your account.</Muted>
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" onSubmitEditing={verify} />
          {error && <ErrorText>{error}</ErrorText>}
          {message && <Muted>{message}</Muted>}
          <Button label="Verify and continue" onPress={verify} busy={busy} disabled={code.length !== 6} />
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
  );
}
