import { View } from "react-native";
import { IconButton, Text } from "@/components/ui";
import { currentMonth, monthLabel, shiftMonth } from "../../../src/lib/format";
import { colors, radius } from "@/theme";

/** The web's month switcher: a pill with previous/next arrows around the month name. */
export function MonthStepper({ month, onChange, placeholder }: { month: string; onChange: (month: string) => void; placeholder?: string }) {
  const atEnd = month === "" || month >= currentMonth();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.md, padding: 3 }}>
      <IconButton icon="chevron-back" label="Previous month" onPress={() => onChange(shiftMonth(month || currentMonth(), month ? -1 : 0))} />
      <Text style={{ minWidth: 112, textAlign: "center", fontSize: 14, lineHeight: 20, fontWeight: "500", color: month ? colors.ink : colors.label }} accessibilityLiveRegion="polite">
        {month ? monthLabel(month) : (placeholder ?? "Pick a month")}
      </Text>
      <IconButton icon="chevron-forward" label="Next month" disabled={atEnd} onPress={() => onChange(shiftMonth(month, 1))} />
    </View>
  );
}
