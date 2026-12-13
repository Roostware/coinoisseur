import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { Tabs, router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo, Text } from "@/components/ui";
import { useUser } from "@/lib/session";
import { colors } from "@/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const TABS: Record<string, { label: string; icon: IconName; active: IconName }> = {
  index: { label: "Dashboard", icon: "grid-outline", active: "grid" },
  receipts: { label: "Receipts", icon: "receipt-outline", active: "receipt" },
  budgets: { label: "Budgets", icon: "wallet-outline", active: "wallet" },
  account: { label: "Account", icon: "person-outline", active: "person" },
};

/** The web's phone tab bar: two tabs, a raised round scan button in the middle, two more tabs. */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const items = state.routes.map((route, index) => ({ route, index, focused: state.index === index }));
  const render = ({ route, index, focused }: (typeof items)[number]) => {
    const meta = TABS[route.name];
    if (!meta) return null;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        onPress={() => {
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", minHeight: 56, gap: 2 }}
        testID={`tab-${index}`}
      >
        <Ionicons name={focused ? meta.active : meta.icon} size={22} color={focused ? colors.gold : colors.muted} />
        <Text style={{ fontSize: 11, lineHeight: 14, color: focused ? colors.gold : colors.muted, fontWeight: focused ? "500" : "400" }}>{meta.label}</Text>
      </Pressable>
    );
  };
  const left = items.slice(0, 2).map(render);
  const right = items.slice(2).map(render);
  return (
    <View style={{ backgroundColor: colors.bgBottom, borderTopWidth: 1, borderTopColor: colors.border, paddingBottom: insets.bottom, flexDirection: "row", alignItems: "center" }}>
      {left}
      <View style={{ width: 84, alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan receipt"
          onPress={() => router.push("/scan")}
          style={({ pressed }) => ({
            marginTop: -26,
            width: 60,
            height: 60,
            borderRadius: 30,
            backgroundColor: pressed ? colors.goldHover : colors.gold,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 4,
            borderColor: colors.bgBottom,
            elevation: 8,
            shadowColor: colors.gold,
          })}
        >
          <Ionicons name="camera" size={26} color={colors.onGold} />
        </Pressable>
        <Text style={{ fontSize: 11, lineHeight: 14, color: colors.muted, marginBottom: 6, marginTop: 2 }}>Scan</Text>
      </View>
      {right}
    </View>
  );
}

function Header() {
  const user = useUser();
  const insets = useSafeAreaInsets();
  const initial = (user.name ?? user.email ?? "?").trim().charAt(0).toUpperCase();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingBottom: 10, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.bgTop, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Logo height={30} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account"
        onPress={() => router.navigate("/account")}
        style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.goldWash, borderWidth: 1, borderColor: colors.goldFaint, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: colors.gold, fontSize: 14, fontWeight: "600" }}>{initial}</Text>
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ header: () => <Header />, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="receipts" />
      <Tabs.Screen name="budgets" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
