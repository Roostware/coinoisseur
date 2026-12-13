import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SWRConfig } from "swr";
import { Button, Centered, Muted } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { SessionProvider, useSession } from "@/lib/session";
import { colors } from "@/theme";

void SplashScreen.preventAutoHideAsync();

function Routes() {
  const { state, retry } = useSession();

  useEffect(() => {
    if (state.status !== "loading") void SplashScreen.hideAsync();
  }, [state.status]);

  if (state.status === "loading") {
    return (
      <Centered>
        <ActivityIndicator color={colors.gold} />
      </Centered>
    );
  }
  if (state.status === "offline") {
    return (
      <Centered>
        <Text style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>Couldn&apos;t reach Coinoisseur</Text>
        <Muted style={{ textAlign: "center" }}>{state.message}</Muted>
        <Button label="Try again" onPress={retry} />
      </Centered>
    );
  }

  const signedIn = state.status === "signedIn";
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="receipt/[id]" options={{ title: "Receipt" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)/sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/forgot" options={{ title: "Reset password" }} />
        <Stack.Screen name="(auth)/sign-up" options={{ title: "Create account" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SessionProvider>
        <SWRConfig value={{ fetcher, revalidateOnFocus: false, shouldRetryOnError: false }}>
          <Routes />
        </SWRConfig>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
