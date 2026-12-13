import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import type { ReceiptStatus } from "../../../shared/types";
import { colors, fonts, radius } from "@/theme";

/** Text in the web app's typeface: IBM Plex Sans picks its weight by font family on Android. */
export function Text({ style, ...props }: TextProps) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const weight = flat?.fontWeight;
  const family = weight === "700" || weight === "bold" || weight === "600" ? fonts.semibold : weight === "500" ? fonts.medium : fonts.regular;
  return <RNText {...props} style={[{ color: colors.ink, fontFamily: family }, style, { fontWeight: "normal" }]} />;
}

/** The page background: the web's top-to-bottom gradient. */
export function Backdrop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient colors={[colors.bgTop, colors.bg, colors.bgBottom]} locations={[0, 0.45, 1]} style={[{ flex: 1 }, style]}>
      {children}
    </LinearGradient>
  );
}

/** The Roostware + Coinoisseur wordmark (public/coinoisseur.svg, 274x72). */
export function Logo({ height = 34 }: { height?: number }) {
  return (
    <Image
      accessibilityLabel="Coinoisseur"
      source={require("../../assets/logo-wordmark.png")}
      style={{ height, width: (height * 274) / 72 }}
      resizeMode="contain"
    />
  );
}

export function Card({
  children,
  style,
  title,
  hint,
  action,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  title?: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <View style={[s.card, style]}>
      {(title || action) && (
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
          <View style={{ flex: 1 }}>
            {title && <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600" }}>{title}</Text>}
            {hint && <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>{hint}</Text>}
          </View>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>{children}</Text>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", letterSpacing: 0.9, color: colors.label, textTransform: "uppercase" }}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ color: colors.muted, fontSize: 14, lineHeight: 20 }, style]}>{children}</Text>;
}

/** A status line with a leading dot: red for errors, gold for information. */
export function Alert({ children, tone = "error" }: { children?: ReactNode; tone?: "error" | "info" }) {
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, padding: 12 }}>
      <View style={[s.dot, { marginTop: 6, backgroundColor: tone === "error" ? colors.danger : colors.gold }]} />
      <Text style={{ flex: 1, color: colors.inkSecondary, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={[s.dot, { backgroundColor: colors.danger }]} />
      <Text style={{ flex: 1, color: colors.inkSecondary, fontSize: 13, lineHeight: 18 }}>{children}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy,
  disabled,
  variant = "primary",
  icon,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: "primary" | "ghost" | "quiet" | "danger";
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const off = busy || disabled;
  const primary = variant === "primary";
  const tint = primary ? colors.onGold : variant === "danger" ? colors.danger : variant === "quiet" ? colors.inkSecondary : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        s.button,
        primary && { backgroundColor: pressed ? colors.goldHover : colors.gold },
        variant === "ghost" && { borderWidth: 1, borderColor: colors.control, backgroundColor: pressed ? colors.hover : "transparent" },
        variant === "danger" && { borderWidth: 1, borderColor: colors.borderStrong },
        variant === "quiet" && { backgroundColor: pressed ? colors.hover : "transparent" },
        off && { opacity: 0.5 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={tint} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {icon && <Ionicons name={icon} size={18} color={tint} />}
          <Text style={{ color: tint, fontSize: 15, fontWeight: "600" }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, disabled, size = 20, color = colors.inkSecondary }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean; size?: number; color?: string }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: pressed ? colors.hover : "transparent", opacity: disabled ? 0.35 : 1 })}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** A 44px labelled input; the border turns gold with a soft ring while focused. */
export function Field({ label, hint, right, ...props }: TextInputProps & { label?: string; hint?: string; right?: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Eyebrow>{label}</Eyebrow>}
      <View
        style={[
          s.inputWrap,
          focused && { borderColor: colors.gold, shadowColor: colors.gold, backgroundColor: colors.bg },
          props.multiline && { alignItems: "flex-start" },
        ]}
      >
        <TextInput
          placeholderTextColor={colors.label}
          selectionColor={colors.gold}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[s.input, props.multiline && { minHeight: 72, textAlignVertical: "top", paddingTop: 10 }, props.style]}
        />
        {right}
      </View>
      {hint && <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{hint}</Text>}
    </View>
  );
}

/** A password input with a Show/Hide toggle, like the web's. */
export function PasswordField({ label, hint, ...props }: TextInputProps & { label?: string; hint?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={label}
      hint={hint}
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!shown}
      right={
        <Pressable accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"} onPress={() => setShown(!shown)} hitSlop={8} style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: colors.inkSecondary, fontSize: 13 }}>{shown ? "Hide" : "Show"}</Text>
        </Pressable>
      }
    />
  );
}

export function Chip({ label, selected, onPress, color, icon }: { label: string; selected?: boolean; onPress: () => void; color?: string | null; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[s.chip, selected && { backgroundColor: colors.goldWash, borderColor: colors.goldRing }]}
    >
      {color !== undefined && <View style={[s.dot, color ? { backgroundColor: color } : { borderWidth: 1, borderColor: colors.control }]} />}
      {icon && <Ionicons name={icon} size={14} color={selected ? colors.gold : colors.inkSecondary} />}
      <Text style={{ color: selected ? colors.ink : colors.inkSecondary, fontSize: 13, lineHeight: 18 }}>{label}</Text>
    </Pressable>
  );
}

/** Segmented control (the web's `mg-seg`). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors.bg, borderRadius: radius.md, padding: 3, alignSelf: "flex-start" }}>
      {options.map(([v, label]) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          onPress={() => onChange(v)}
          style={{ paddingHorizontal: 12, minHeight: 34, justifyContent: "center", borderRadius: radius.sm + 1, backgroundColor: v === value ? colors.surfaceRaised : "transparent" }}
        >
          <Text style={{ fontSize: 13, color: v === value ? colors.ink : colors.muted, fontWeight: v === value ? "500" : "400" }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const STATUS_LABELS: Record<ReceiptStatus, string> = {
  PENDING: "Uploading",
  PROCESSING: "Reading…",
  PROCESSED: "Ready",
  FAILED: "Needs review",
};

/** The state is always spelled out, never carried by color alone. */
export function StatusBadge({ status }: { status: ReceiptStatus }) {
  const ready = status === "PROCESSED";
  return (
    <View style={[s.badge, ready ? { borderColor: colors.goldRing, backgroundColor: colors.goldWash } : { borderColor: colors.borderStrong }]}>
      {ready ? (
        <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="checkmark" size={10} color={colors.onGold} />
        </View>
      ) : (
        <View style={[s.dot, { backgroundColor: status === "FAILED" ? colors.danger : colors.gold }]} />
      )}
      <Text style={{ fontSize: 12, lineHeight: 16 }}>{STATUS_LABELS[status]}</Text>
    </View>
  );
}

/** A progress bar. `pace` (0..1) draws the tick where an even pace would be today. */
export function Meter({ fraction, color = colors.gold, over, height = 6, pace }: { fraction: number; color?: string; over?: boolean; height?: number; pace?: number | null }) {
  return (
    <View style={{ height, borderRadius: height <= 6 ? radius.xs : radius.sm, backgroundColor: colors.track, overflow: "visible" }}>
      <View style={{ width: `${Math.min(1, Math.max(0, fraction)) * 100}%`, height: "100%", borderRadius: height <= 6 ? radius.xs : radius.sm, backgroundColor: over ? colors.danger : color }} />
      {pace != null && <View style={{ position: "absolute", top: -3, bottom: -3, width: 2, borderRadius: 1, left: `${Math.min(1, pace) * 100}%`, marginLeft: -1, backgroundColor: height > 6 ? colors.ink : colors.inkSecondary }} />}
    </View>
  );
}

/** A pulsing placeholder block. */
export function Skeleton({ height, width, style }: { height: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const [a] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([Animated.timing(a, { toValue: 1, duration: 800, useNativeDriver: true }), Animated.timing(a, { toValue: 0.5, duration: 800, useNativeDriver: true })]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[{ height, width: width ?? "100%", borderRadius: radius.md, backgroundColor: colors.surfaceRaised, opacity: a }, style]} />;
}

export function Centered({ children }: { children: ReactNode }) {
  return (
    <Backdrop>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }}>{children}</View>
    </Backdrop>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 3,
    shadowColor: "#000",
  },
  button: { minHeight: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radius.sm,
    minHeight: 44,
    shadowOpacity: 0,
  },
  input: { flex: 1, minHeight: 42, paddingHorizontal: 12, color: colors.ink, fontSize: 16, fontFamily: fonts.regular },
  chip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bg },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
});
