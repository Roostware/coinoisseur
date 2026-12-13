import type { ReactNode } from "react";
import { View } from "react-native";
import { Card, Text } from "@/components/ui";
import { colors, radius } from "@/theme";

/** A secondary stat: a quiet label, the value large, and one line of context. */
export function StatTile({ icon, label, value, note }: { icon: ReactNode; label: string; value: ReactNode; note: ReactNode }) {
  return (
    <Card style={{ flex: 1, padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text numberOfLines={2} style={{ flex: 1, fontSize: 13, lineHeight: 18, color: colors.muted }}>{label}</Text>
        <View style={{ width: 28, height: 28, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.goldFaint, backgroundColor: colors.goldWash, alignItems: "center", justifyContent: "center" }}>
          {icon}
        </View>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ marginTop: 10, fontSize: 28, lineHeight: 36, fontWeight: "600", letterSpacing: -0.5 }}>{value}</Text>
      <Text numberOfLines={2} style={{ marginTop: 2, fontSize: 12, lineHeight: 17, color: colors.muted }}>{note}</Text>
    </Card>
  );
}
