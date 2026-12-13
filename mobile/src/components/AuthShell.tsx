import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo, Text } from "@/components/ui";
import { colors, radius } from "@/theme";

/** The web's auth page: coin background, wordmark, a centred card, and the Roostware footer. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Image source={require("../../assets/auth-bg.png")} resizeMode="cover" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%" }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}
        >
          <View style={{ marginBottom: 28 }}>
            <Logo height={44} />
          </View>
          <View
            style={{
              width: "100%",
              maxWidth: 420,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.borderStrong,
              padding: 24,
              elevation: 8,
              shadowColor: "#000",
            }}
          >
            <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>{title}</Text>
            {subtitle ? <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: colors.inkSecondary }}>{subtitle}</Text> : null}
            <View style={{ marginTop: 24, gap: 16 }}>{children}</View>
          </View>
          <Text style={{ marginTop: 24, fontSize: 12, lineHeight: 16, color: colors.label }}>A Roostware product</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** "or use your email" rule between the Google button and the email form. */
export function Divider({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.borderStrong }} />
      <Text style={{ fontSize: 12, lineHeight: 16, color: colors.label }}>{children}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.borderStrong }} />
    </View>
  );
}

/** A small gold text link. */
export function TextLink({ children, onPress, muted }: { children: ReactNode; onPress: () => void; muted?: boolean }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={8} style={{ minHeight: 28, justifyContent: "center" }}>
      <Text style={{ fontSize: 13, lineHeight: 18, color: muted ? colors.muted : colors.gold }}>{children}</Text>
    </Pressable>
  );
}

/** "Continue with Google", following Google's branding rules for a dark theme (as on the web). */
export function GoogleButton({ onPress, disabled, busy }: { onPress: () => void; disabled?: boolean; busy?: boolean }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled || busy}
      style={{
        height: 44,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: "#8e918f",
        backgroundColor: pressed ? "#2a2b2d" : "#131314",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Image source={require("../../assets/google-g.png")} style={{ width: 18, height: 18 }} />
      <Text style={{ color: "#e3e3e3", fontSize: 14, fontWeight: "500" }}>{busy ? "Opening Google…" : "Continue with Google"}</Text>
    </Pressable>
  );
}

export const goBack = () => (router.canGoBack() ? router.back() : router.replace("/sign-in"));
