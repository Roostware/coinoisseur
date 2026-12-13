import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, TextInput, View } from "react-native";
import useSWR from "swr";
import type { Category, ReceiptStatus, ReceiptSummary } from "../../../../shared/types";
import { currentMonth, formatCents } from "../../../../src/lib/format";
import { MonthStepper } from "@/components/MonthStepper";
import { pollWhileReading } from "@/components/ReceiptRow";
import { UploadZone } from "@/components/UploadZone";
import { ReceiptRows } from "@/components/dashboard/ReceiptRows";
import { Backdrop, Card, Chip, ErrorText, Segmented, Skeleton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { colors, fonts, radius } from "@/theme";

export default function Receipts() {
  // "" means all time (the latest receipts across every month).
  const [month, setMonth] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [status, setStatus] = useState<"all" | ReceiptStatus>("all");
  const [refreshing, setRefreshing] = useState(false);
  const key = `/api/receipts?limit=200${month ? `&month=${month}` : ""}`;
  const { data, error, mutate } = useSWR<{ receipts: ReceiptSummary[] }>(key, { refreshInterval: pollWhileReading });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.receipts ?? []).filter((r) => {
      if (q && !(r.merchant ?? "receipt").toLowerCase().includes(q)) return false;
      if (category !== null && (r.categoryId ?? "none") !== category) return false;
      if (status !== "all" && r.status !== status) return false;
      return true;
    });
  }, [data, query, category, status]);
  const total = shown.reduce((s, r) => s + (r.totalCents ?? 0), 0);
  const filtering = query !== "" || category !== null || status !== "all" || month !== "";

  return (
    <Backdrop>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.gold}
            colors={[colors.gold]}
            progressBackgroundColor={colors.surface}
            onRefresh={async () => {
              setRefreshing(true);
              await mutate();
              setRefreshing(false);
            }}
          />
        }
      >
        <View>
          <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>Receipts</Text>
          <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.muted }}>
            {data ? `${shown.length} ${shown.length === 1 ? "receipt" : "receipts"} · ${formatCents(total)}` : "Loading…"}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <Chip label="All time" selected={month === ""} onPress={() => setMonth("")} />
          <MonthStepper month={month} onChange={(m) => setMonth(m > currentMonth() ? currentMonth() : m)} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.control, borderRadius: radius.sm, minHeight: 44, paddingHorizontal: 12, gap: 8 }}>
          <Ionicons name="search" size={16} color={colors.label} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search merchants"
            placeholderTextColor={colors.label}
            selectionColor={colors.gold}
            style={{ flex: 1, color: colors.ink, fontSize: 16, fontFamily: fonts.regular, minHeight: 42 }}
          />
        </View>

        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            ["all", "All"],
            ["PROCESSED", "Ready"],
            ["FAILED", "Needs review"],
          ]}
        />

        {cats && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {cats.categories.map((c) => (
              <Chip key={c.id} label={c.name} color={c.color} selected={category === c.id} onPress={() => setCategory(category === c.id ? null : c.id)} />
            ))}
            <Chip label="Uncategorized" color="" selected={category === "none"} onPress={() => setCategory(category === "none" ? null : "none")} />
          </View>
        )}

        {error && <ErrorText>{errorMessage(error)}</ErrorText>}

        <Card style={{ padding: 8 }}>
          {!data && !error && (
            <View style={{ gap: 8, padding: 8 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={56} />
              ))}
            </View>
          )}
          {data && shown.length === 0 && (
            <Text style={{ paddingHorizontal: 16, paddingVertical: 40, textAlign: "center", fontSize: 14, lineHeight: 20, color: colors.muted }}>
              {filtering ? "No receipts match these filters." : "No receipts yet. Scan one to get started."}
            </Text>
          )}
          {shown.length > 0 && <ReceiptRows receipts={shown} categories={cats?.categories} showBadge="always" />}
        </Card>

        <Card>
          <UploadZone />
        </Card>
      </ScrollView>
    </Backdrop>
  );
}
