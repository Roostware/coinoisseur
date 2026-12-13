import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import useSWR, { useSWRConfig } from "swr";
import type { Category, Receipt, ReceiptUpdate } from "../../../../shared/types";
import { centsToInput, formatCents, parseMoney } from "../../../../src/lib/format";
import { Button, Card, Chip, ErrorText, Field, Muted, StatusBadge } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { colors } from "@/theme";

interface ItemDraft {
  description: string;
  quantity: string;
  amount: string;
}

function Editor({ receipt, categories, onSaved }: { receipt: Receipt; categories: Category[]; onSaved: () => void }) {
  const { mutate: mutateAll } = useSWRConfig();
  const [merchant, setMerchant] = useState(receipt.merchant ?? "");
  const [date, setDate] = useState(receipt.purchaseDate ?? "");
  const [total, setTotal] = useState(centsToInput(receipt.totalCents));
  const [tax, setTax] = useState(centsToInput(receipt.taxCents));
  const [categoryId, setCategoryId] = useState<string | null>(receipt.categoryId);
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    receipt.items.map((i) => ({
      description: i.description,
      quantity: i.quantity === null ? "" : String(i.quantity),
      amount: centsToInput(i.amountCents),
    })),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const refreshLists = () => mutateAll((key) => typeof key === "string" && key.startsWith("/api/"));
  const setItem = (idx: number, patch: Partial<ItemDraft>) => setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  async function save() {
    const totalCents = parseMoney(total);
    const taxCents = parseMoney(tax);
    const parsedItems = items
      .filter((i) => i.description.trim())
      .map((i) => ({
        description: i.description.trim(),
        quantity: i.quantity.trim() === "" ? null : Number(i.quantity),
        amountCents: parseMoney(i.amount) ?? 0,
      }));
    if (Number.isNaN(totalCents) || Number.isNaN(taxCents) || parsedItems.some((i) => Number.isNaN(i.amountCents) || Number.isNaN(i.quantity))) {
      return setMessage({ text: "Please enter amounts like 12.34.", error: true });
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setMessage({ text: "Enter the date as YYYY-MM-DD.", error: true });
    const update: ReceiptUpdate = {
      merchant: merchant.trim() || null,
      purchaseDate: date || null,
      totalCents,
      taxCents,
      categoryId,
      notes: notes.trim() || null,
      items: parsedItems,
    };
    setSaving(true);
    setMessage(null);
    try {
      await api(`/api/receipts/${receipt.id}`, { method: "PATCH", body: update });
      setMessage({ text: "Saved.", error: false });
      onSaved();
      void refreshLists();
    } catch (err) {
      setMessage({ text: errorMessage(err, "Save failed."), error: true });
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    Alert.alert("Delete this receipt?", "The receipt and its photo will be removed.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          void api(`/api/receipts/${receipt.id}`, { method: "DELETE" }).then(
            () => {
              void refreshLists();
              router.back();
            },
            (err) => setMessage({ text: errorMessage(err, "Delete failed."), error: true }),
          ),
      },
    ]);
  }

  return (
    <View style={{ gap: 14 }}>
      <Field label="Merchant" value={merchant} onChangeText={setMerchant} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={`Total (${receipt.currency})`} value={total} onChangeText={setTotal} keyboardType="decimal-pad" />
        </View>
      </View>
      <Field label="Tax" value={tax} onChangeText={setTax} keyboardType="decimal-pad" />

      <View style={{ gap: 6 }}>
        <Text style={{ color: colors.inkSecondary, fontSize: 13 }}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          <Chip label="Uncategorized" selected={categoryId === null} onPress={() => setCategoryId(null)} />
          {categories.map((c) => (
            <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </ScrollView>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.ink, fontSize: 15, fontWeight: "600" }}>Items</Text>
        {items.map((item, idx) => (
          <Card key={idx} style={{ gap: 10, padding: 12 }}>
            <Field label="Description" value={item.description} onChangeText={(v) => setItem(idx, { description: v })} />
            <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-end" }}>
              <View style={{ width: 80 }}>
                <Field label="Qty" value={item.quantity} onChangeText={(v) => setItem(idx, { quantity: v })} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Amount" value={item.amount} onChangeText={(v) => setItem(idx, { amount: v })} keyboardType="decimal-pad" />
              </View>
              <Pressable onPress={() => setItems(items.filter((_, i) => i !== idx))} accessibilityLabel="Remove item" hitSlop={8} style={{ paddingVertical: 12 }}>
                <Text style={{ color: colors.muted, fontSize: 22 }}>×</Text>
              </Pressable>
            </View>
          </Card>
        ))}
        <Pressable onPress={() => setItems([...items, { description: "", quantity: "", amount: "" }])} hitSlop={8}>
          <Text style={{ color: colors.gold }}>+ Add item</Text>
        </Pressable>
      </View>

      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />

      {message && (message.error ? <ErrorText>{message.text}</ErrorText> : <Muted>{message.text}</Muted>)}
      <Button label="Save" onPress={save} busy={saving} />
      <Button label="Delete receipt" variant="danger" onPress={remove} disabled={saving} />
    </View>
  );
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, mutate } = useSWR<{ receipt: Receipt }>(`/api/receipts/${id}`, {
    // Poll while the receipt is being read.
    refreshInterval: (latest) => (latest && (latest.receipt.status === "PENDING" || latest.receipt.status === "PROCESSING") ? 2000 : 0),
  });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories");

  if (error) return <View style={{ padding: 16 }}><ErrorText>{error.message}</ErrorText></View>;
  if (!data || !cats) return <View style={{ padding: 24 }}><ActivityIndicator color={colors.gold} /></View>;
  const { receipt } = data;
  const busy = receipt.status === "PENDING" || receipt.status === "PROCESSING";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: receipt.merchant ?? "Receipt" }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        {receipt.imageUrl && (
          <Image source={{ uri: receipt.imageUrl }} accessibilityLabel="Receipt photo" resizeMode="contain" style={{ width: "100%", height: 280, borderRadius: 12, backgroundColor: colors.surface }} />
        )}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <StatusBadge status={receipt.status} />
          <Text style={{ color: colors.ink, fontSize: 20, fontVariant: ["tabular-nums"] }}>{formatCents(receipt.totalCents, receipt.currency)}</Text>
        </View>
        {busy && <Muted>Reading your receipt… this usually takes a few seconds.</Muted>}
        {receipt.status === "FAILED" && receipt.error && <ErrorText>{receipt.error}</ErrorText>}
        {!busy && (
          // Re-mount the editor when fresh data arrives after processing.
          <Editor key={`${receipt.id}-${receipt.status}`} receipt={receipt} categories={cats.categories} onSaved={() => void mutate()} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
