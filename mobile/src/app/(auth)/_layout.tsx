import { Stack } from "expo-router";
import { colors } from "@/theme";

// Without this the stack opens on the first screen alphabetically (forgot), not sign-in.
export const unstable_settings = { initialRouteName: "sign-in" };

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="forgot" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}
