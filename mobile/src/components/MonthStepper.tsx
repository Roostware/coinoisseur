import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { currentMonth, monthLabel, shiftMonth } from "../../../src/lib/format";
import { colors } from "@/theme";

export function MonthStepper({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const isCurrent = month >= currentMonth();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Pressable accessibilityLabel="Previous month" hitSlop={10} onPress={() => onChange(shiftMonth(month, -1))} style={{ padding: 8 }}>
        <Ionicons name="chevron-back" size={22} color={colors.ink} />
      </Pressable>
      <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "600" }} accessibilityLiveRegion="polite">
        {monthLabel(month)}
      </Text>
      <Pressable
        accessibilityLabel="Next month"
        hitSlop={10}
        disabled={isCurrent}
        onPress={() => onChange(shiftMonth(month, 1))}
        style={{ padding: 8, opacity: isCurrent ? 0.3 : 1 }}
      >
        <Ionicons name="chevron-forward" size={22} color={colors.ink} />
      </Pressable>
    </View>
  );
}
