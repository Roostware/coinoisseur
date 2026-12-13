import { useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import useSWR from "swr";
import type { Category } from "../../../../shared/types";
import { centsToInput, parseMoney } from "../../../../src/lib/format";
import { Button, Card, ErrorText, Field, Muted, Title } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { categoryColors, colors } from "@/theme";

function CategoryRow({ category, onChange }: { category: Category; onChange: () => void }) {
  const [limit, setLimit] = useState(centsToInput(category.monthlyLimitCents));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = limit !== centsToInput(category.monthlyLimitCents);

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
    Alert.alert(`Delete "${category.name}"?`, "Its receipts become uncategorized.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void api(`/api/categories/${category.id}`, { method: "DELETE" }).then(onChange, (e) => setError(errorMessage(e))),
      },
    ]);
  }

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: category.color }} />
        <Text style={{ color: colors.ink, fontSize: 16, fontWeight: "500", flex: 1 }}>{category.name}</Text>
        <Pressable onPress={remove} hitSlop={10} accessibilityLabel={`Delete ${category.name}`}>
          <Text style={{ color: colors.muted }}>Delete</Text>
        </Pressable>
      </View>
      <Field label="Monthly budget" value={limit} onChangeText={setLimit} placeholder="No limit" keyboardType="decimal-pad" />
      {error && <ErrorText>{error}</ErrorText>}
      {dirty && <Button label="Save" onPress={save} busy={busy} />}
    </Card>
  );
}

export default function Budgets() {
  const { data, error, mutate } = useSWR<{ categories: Category[] }>("/api/categories");
  const [name, setName] = useState("");
  const [color, setColor] = useState(categoryColors[2]!);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  async function add() {
    setAdding(true);
    setAddError(null);
    try {
      await api("/api/categories", { method: "POST", body: { name: name.trim(), color } });
      setName("");
      await mutate();
    } catch (err) {
      setAddError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  return (
    <FlatList
      data={data?.categories ?? []}
      keyExtractor={(c) => `${c.id}-${c.monthlyLimitCents}`}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={
        <View style={{ marginBottom: 4 }}>
          <Muted>Set a monthly limit for each category. Leave it empty for no limit.</Muted>
          {error && <ErrorText>{error.message}</ErrorText>}
        </View>
      }
      renderItem={({ item }) => <CategoryRow category={item} onChange={() => void mutate()} />}
      ListFooterComponent={
        <Card style={{ gap: 12, marginTop: 4 }}>
          <Title>New category</Title>
          <Field label="Name" value={name} onChangeText={setName} maxLength={60} placeholder="e.g. Coffee" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {categoryColors.map((c) => (
              <Pressable
                key={c}
                accessibilityLabel={`Color ${c}`}
                onPress={() => setColor(c)}
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: 3, borderColor: color === c ? colors.ink : "transparent" }}
              />
            ))}
          </View>
          {addError && <ErrorText>{addError}</ErrorText>}
          <Button label="Add category" onPress={add} busy={adding} disabled={!name.trim()} />
        </Card>
      }
    />
  );
}
