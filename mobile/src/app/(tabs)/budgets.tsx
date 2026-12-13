import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert as NativeAlert, Pressable, RefreshControl, ScrollView, View } from "react-native";
import useSWR from "swr";
import type { Category, MonthSummary } from "../../../../shared/types";
import { centsToInput, currentMonth, formatCents, monthLabel, parseMoney } from "../../../../src/lib/format";
import { Backdrop, Button, Card, ErrorText, Field, IconButton, Meter, Skeleton, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { categoryColors, colors, radius } from "@/theme";

function CategoryRow({ category, spentCents, onChange }: { category: Category; spentCents: number; onChange: () => void }) {
  const [limit, setLimit] = useState(centsToInput(category.monthlyLimitCents));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = limit !== centsToInput(category.monthlyLimitCents);
  const cap = category.monthlyLimitCents;
  const ratio = cap ? spentCents / cap : 0;

  async function save() {
    const cents = parseMoney(limit);
    if (Number.isNaN(cents) || (cents !== null && cents < 0)) return setError("Enter an amount like 250.00");
    setError(null);
    setBusy(true);
    try {
      await api(`/api/categories/${category.id}`, { method: "PATCH", body: { monthlyLimitCents: cents } });
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    NativeAlert.alert(`Delete "${category.name}"?`, "Its receipts become uncategorized.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void api(`/api/categories/${category.id}`, { method: "DELETE" }).then(onChange, (e) => setError(errorMessage(e))),
      },
    ]);
  }

  return (
    <Card style={{ padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: category.color }} />
        <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, lineHeight: 24, fontWeight: "600" }}>{category.name}</Text>
        <IconButton icon="trash-outline" label={`Delete ${category.name}`} onPress={remove} size={18} />
      </View>
      <View style={{ marginTop: 8, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label="Monthly budget" value={limit} onChangeText={setLimit} placeholder="No limit" keyboardType="decimal-pad" />
        </View>
        {dirty && (
          <View style={{ width: 96 }}>
            <Button label={busy ? "Saving…" : "Save"} onPress={save} busy={busy} />
          </View>
        )}
      </View>
      {error && (
        <View style={{ marginTop: 12 }}>
          <ErrorText>{error}</ErrorText>
        </View>
      )}
      {cap ? (
        <View style={{ marginTop: 16 }}>
          <Meter fraction={ratio} over={ratio > 1} />
          <Text style={{ marginTop: 8, fontSize: 12, lineHeight: 18, color: colors.muted }}>
            {formatCents(spentCents)} spent so far this month · {ratio > 1 ? `${formatCents(spentCents - cap)} over` : `${formatCents(cap - spentCents)} left`}
          </Text>
        </View>
      ) : (
        <Text style={{ marginTop: 12, fontSize: 12, lineHeight: 18, color: colors.muted }}>No limit set. {formatCents(spentCents)} spent this month.</Text>
      )}
    </Card>
  );
}

export default function Budgets() {
  const month = currentMonth();
  const { data, error, mutate } = useSWR<{ categories: Category[] }>("/api/categories");
  const { data: summary, mutate: refreshSummary } = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`);
  const [name, setName] = useState("");
  const [color, setColor] = useState(categoryColors[2]!);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const spentBy = new Map(summary?.summary.categories.map((c) => [c.categoryId, c.spentCents]));
  const totalLimit = data?.categories.reduce((s, c) => s + (c.monthlyLimitCents ?? 0), 0) ?? 0;

  async function add() {
    if (!name.trim()) return;
    setAdding(true);
    setAddError(null);
    try {
      await api("/api/categories", { method: "POST", body: { name: name.trim(), color } });
      setName("");
      await mutate();
    } catch (err) {
      setAddError(errorMessage(err, "Couldn't add the category."));
    } finally {
      setAdding(false);
    }
  }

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
              await Promise.all([mutate(), refreshSummary()]);
              setRefreshing(false);
            }}
          />
        }
      >
        <View>
          <Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>Budgets</Text>
          <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.muted }}>
            Set a monthly limit for each category. Leave it empty for no limit.
            {totalLimit > 0 ? ` Together your limits add up to ${formatCents(totalLimit)} a month.` : ""} Spending shown is for {monthLabel(month)}.
          </Text>
        </View>
        {error && <ErrorText>{errorMessage(error)}</ErrorText>}
        {!data && [0, 1, 2].map((i) => <Skeleton key={i} height={140} />)}
        {data?.categories.map((c) => (
          <CategoryRow key={`${c.id}-${c.monthlyLimitCents}`} category={c} spentCents={spentBy.get(c.id) ?? 0} onChange={() => void Promise.all([mutate(), refreshSummary()])} />
        ))}

        <Card>
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: "600" }}>New category</Text>
          <View style={{ marginTop: 16, gap: 16 }}>
            <Field label="Name" value={name} onChangeText={setName} maxLength={60} placeholder="e.g. Coffee" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {categoryColors.map((c) => (
                <Pressable
                  key={c}
                  accessibilityLabel={`Color ${c}`}
                  accessibilityState={{ selected: color === c }}
                  onPress={() => setColor(c)}
                  style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: c, borderWidth: 2, borderColor: color === c ? colors.ink : "transparent", alignItems: "center", justifyContent: "center" }}
                >
                  {color === c && <Ionicons name="checkmark" size={18} color={colors.onGold} />}
                </Pressable>
              ))}
            </View>
            {addError && <ErrorText>{addError}</ErrorText>}
            <Button label={adding ? "Adding…" : "Add category"} icon="add" variant="ghost" onPress={add} busy={adding} disabled={!name.trim()} />
          </View>
        </Card>
      </ScrollView>
    </Backdrop>
  );
}
