import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { colors } from "@/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
const tab = (title: string, icon: IconName, iconOutline: IconName) => ({
  title,
  // React Navigation types the color as any ColorValue; here it is always the string set above.
  tabBarIcon: (p: { color: unknown; focused: boolean; size: number }) => (
    <Ionicons name={p.focused ? icon : iconOutline} size={p.size} color={p.color as string} />
  ),
});

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.bgDeep, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="index" options={tab("Dashboard", "pie-chart", "pie-chart-outline")} />
      <Tabs.Screen name="receipts" options={tab("Receipts", "receipt", "receipt-outline")} />
      <Tabs.Screen name="scan" options={tab("Scan", "camera", "camera-outline")} />
      <Tabs.Screen name="budgets" options={tab("Budgets", "wallet", "wallet-outline")} />
      <Tabs.Screen name="account" options={tab("Account", "person-circle", "person-circle-outline")} />
    </Tabs>
  );
}
