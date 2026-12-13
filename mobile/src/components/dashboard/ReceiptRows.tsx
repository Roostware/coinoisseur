import { router } from "expo-router";
import { Pressable, View } from "react-native";
import type { Category, ReceiptSummary } from "../../../../shared/types";
import { StatusBadge, Text } from "@/components/ui";
import { formatCents, formatDate } from "../../../../src/lib/format";
import { colors } from "@/theme";

/** Receipt list rows shared by the dashboard and the receipts page. */
export function ReceiptRows({
  receipts,
  categories,
  showBadge = "unfinished",
}: {
  receipts: ReceiptSummary[];
  categories: Category[] | undefined;
  /** "always" shows a status chip on every row; "unfinished" only on receipts that are not ready. */
  showBadge?: "always" | "unfinished";
}) {
  const byId = new Map(categories?.map((c) => [c.id, c]));
  return (
    <View>
      {receipts.map((r, i) => {
        const cat = r.categoryId ? byId.get(r.categoryId) : undefined;
        return (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: r.id } })}
            style={({ pressed }) => ({
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              paddingHorizontal: 4,
              paddingVertical: 12,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.border,
              backgroundColor: pressed ? colors.hover : "transparent",
            })}
          >
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 20, fontWeight: "500" }}>{r.merchant ?? "Receipt"}</Text>
              <View style={{ marginTop: 2, flexDirection: "row", alignItems: "center", gap: 8 }}>
                {cat && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cat.color }} />}
                <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, lineHeight: 18, color: colors.muted }}>
                  {formatDate(r.purchaseDate)}
                  {cat ? ` · ${cat.name}` : r.status === "PROCESSED" ? " · Uncategorized" : ""}
                </Text>
              </View>
            </View>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", fontVariant: ["tabular-nums"] }}>{formatCents(r.totalCents, r.currency)}</Text>
              {(showBadge === "always" || r.status !== "PROCESSED") && <StatusBadge status={r.status} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
