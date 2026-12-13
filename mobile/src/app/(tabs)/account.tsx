import Constants from "expo-constants";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, Muted } from "@/components/ui";
import { useSession, useUser } from "@/lib/session";
import { colors } from "@/theme";

export default function Account() {
  const user = useUser();
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ padding: 16, gap: 16 }}>
      <Card style={{ gap: 4 }}>
        <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>{user.name ?? user.email ?? "Your account"}</Text>
        {user.name && user.email && <Muted>{user.email}</Muted>}
      </Card>
      <Button
        label="Sign out"
        variant="secondary"
        busy={busy}
        onPress={() => {
          setBusy(true);
          void signOut();
        }}
      />
      <Muted style={{ textAlign: "center" }}>Coinoisseur {Constants.expoConfig?.version}</Muted>
    </View>
  );
}
