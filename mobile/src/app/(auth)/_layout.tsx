import { Stack } from "expo-router";
import { colors } from "@/theme";

// Without this the stack opens on the first screen alphabetically (forgot), not sign-in.
export const unstable_settings = { initialRouteName: "sign-in" };

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="forgot" options={{ title: "Reset password" }} />
      <Stack.Screen name="sign-up" options={{ title: "Create account" }} />
    </Stack>
  );
}
