import Constants from "expo-constants";
import { useState } from "react";
import { View } from "react-native";
import { Backdrop, Button, Card, Text } from "@/components/ui";
import { useSession, useUser } from "@/lib/session";
import { colors } from "@/theme";

export default function Account() {
  const user = useUser();
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <Backdrop>
      <View style={{ padding: 16, gap: 16 }}>
        <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>Account</Text>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.goldWash, borderWidth: 1, borderColor: colors.goldFaint, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.gold, fontSize: 20, fontWeight: "600" }}>{initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 18, lineHeight: 26, fontWeight: "600" }}>{user.name ?? user.email ?? "Your account"}</Text>
            {user.name && user.email && <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted }}>{user.email}</Text>}
          </View>
        </Card>
        <Button
          label="Sign out"
          icon="log-out-outline"
          variant="ghost"
          busy={busy}
          onPress={() => {
            setBusy(true);
            void signOut();
          }}
        />
        <Text style={{ textAlign: "center", fontSize: 12, color: colors.label }}>A Roostware product · Coinoisseur {Constants.expoConfig?.version}</Text>
      </View>
    </Backdrop>
  );
}
