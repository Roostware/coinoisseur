import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { ReceiptSummary } from "../../../shared/types";
import { formatCents, formatDate } from "../../../src/lib/format";
import { colors } from "@/theme";
import { StatusBadge } from "./ui";

export function ReceiptRow({ receipt, categoryName }: { receipt: ReceiptSummary; categoryName?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: receipt.id } })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontSize: 16, fontWeight: "500" }}>
          {receipt.merchant ?? "Receipt"}
        </Text>
        <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
          {formatDate(receipt.purchaseDate)}
          {categoryName ? ` · ${categoryName}` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Text style={{ color: colors.ink, fontSize: 16, fontVariant: ["tabular-nums"] }}>{formatCents(receipt.totalCents, receipt.currency)}</Text>
        {receipt.status !== "PROCESSED" && <StatusBadge status={receipt.status} />}
      </View>
    </Pressable>
  );
}

/** Refresh every few seconds while any receipt is still being read. */
export const pollWhileReading = (latest?: { receipts: ReceiptSummary[] }) =>
  latest?.receipts.some((r) => r.status === "PENDING" || r.status === "PROCESSING") ? 3000 : 0;
