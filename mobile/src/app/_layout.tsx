import { IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, useFonts } from "@expo-google-fonts/ibm-plex-sans";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SWRConfig } from "swr";
import { Button, Centered, Muted, Text } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { SessionProvider, useSession } from "@/lib/session";
import { colors } from "@/theme";

void SplashScreen.preventAutoHideAsync();

function Routes() {
  const { state, retry } = useSession();
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold });

  useEffect(() => {
    if (state.status !== "loading" && (fontsLoaded || fontError)) void SplashScreen.hideAsync();
  }, [state.status, fontsLoaded, fontError]);

  if (state.status === "loading" || !(fontsLoaded || fontError)) {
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
        headerTitleStyle: { fontFamily: "IBMPlexSans_600SemiBold" },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="receipt/[id]" options={{ title: "Receipt" }} />
        <Stack.Screen name="scan" options={{ headerShown: false, presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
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
