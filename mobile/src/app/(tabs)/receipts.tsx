import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import useSWR from "swr";
import type { Category, ReceiptSummary } from "../../../../shared/types";
import { currentMonth } from "../../../../src/lib/format";
import { MonthStepper } from "@/components/MonthStepper";
import { pollWhileReading, ReceiptRow } from "@/components/ReceiptRow";
import { Chip, ErrorText, Muted } from "@/components/ui";
import { colors } from "@/theme";

export default function Receipts() {
  const [month, setMonth] = useState<string | null>(currentMonth());
  const { data, error, mutate, isLoading } = useSWR<{ receipts: ReceiptSummary[] }>(
    `/api/receipts?limit=200${month ? `&month=${month}` : ""}`,
    { refreshInterval: pollWhileReading },
  );
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories");
  const names = useMemo(() => new Map(cats?.categories.map((c) => [c.id, c.name])), [cats]);
  const [refreshing, setRefreshing] = useState(false);

  return (
    <FlatList
      data={data?.receipts ?? []}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, flexGrow: 1 }}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await mutate();
        setRefreshing(false);
      }}
      ListHeaderComponent={
        <View style={{ gap: 8, marginBottom: 8 }}>
          {month ? <MonthStepper month={month} onChange={setMonth} /> : <Muted>All receipts</Muted>}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="This month" selected={month === currentMonth()} onPress={() => setMonth(currentMonth())} />
            <Chip label="All time" selected={month === null} onPress={() => setMonth(null)} />
          </View>
          {error && <ErrorText>{error.message}</ErrorText>}
        </View>
      }
      ListEmptyComponent={!isLoading && !error ? <Muted>No receipts found.</Muted> : undefined}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border }} />}
      renderItem={({ item }) => <ReceiptRow receipt={item} categoryName={item.categoryId ? names.get(item.categoryId) : "Uncategorized"} />}
    />
  );
}
