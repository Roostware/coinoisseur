import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import type { ReceiptStatus } from "../../../shared/types";
import { colors, radius } from "@/theme";

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <Text style={s.error}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  busy,
  disabled,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
}) {
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [s.button, variant === "primary" && s.buttonPrimary, variant !== "primary" && s.buttonOutline, off && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
    >
      {busy ? (
        <ActivityIndicator color={variant === "primary" ? colors.onGold : colors.ink} />
      ) : (
        <Text style={[s.buttonText, variant === "primary" ? { color: colors.onGold } : { color: variant === "danger" ? colors.danger : colors.ink }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        selectionColor={colors.gold}
        {...props}
        style={[s.input, props.multiline && { minHeight: 72, textAlignVertical: "top" }, props.style]}
      />
    </View>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={[s.chip, selected && s.chipSelected]}>
      {color && <View style={[s.dot, { backgroundColor: color }]} />}
      <Text style={{ color: selected ? colors.gold : colors.inkSecondary, fontSize: 13 }}>{label}</Text>
    </Pressable>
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
  const dot = status === "PROCESSED" ? colors.gold : status === "FAILED" ? colors.danger : colors.gold;
  return (
    <View style={s.badge}>
      <View style={[s.dot, { backgroundColor: dot, opacity: status === "PROCESSED" ? 1 : 0.7 }]} />
      <Text style={{ color: colors.ink, fontSize: 12 }}>{STATUS_LABELS[status]}</Text>
    </View>
  );
}

/** A horizontal progress bar. */
export function Meter({ fraction, color = colors.gold, over }: { fraction: number; color?: string; over?: boolean }) {
  return (
    <View style={s.track}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: over ? colors.danger : color }} />
    </View>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16, backgroundColor: colors.bg }}>{children}</View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  muted: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
  label: { color: colors.inkSecondary, fontSize: 13 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.ink,
    fontSize: 16,
  },
  button: { minHeight: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  buttonPrimary: { backgroundColor: colors.gold },
  buttonOutline: { borderWidth: 1, borderColor: colors.borderStrong },
  buttonText: { fontSize: 16, fontWeight: "600" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface },
  chipSelected: { borderColor: colors.gold, backgroundColor: colors.goldWash },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: "hidden" },
});
