import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert as NativeAlert, Image, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import useSWR, { useSWRConfig } from "swr";
import type { Category, Receipt, ReceiptUpdate } from "../../../../shared/types";
import { centsToInput, formatCents, formatDate, parseMoney } from "../../../../src/lib/format";
import { Backdrop, Button, Card, Chip, ErrorText, Eyebrow, Field, IconButton, Skeleton, StatusBadge, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { colors, radius } from "@/theme";

interface ItemDraft {
  description: string;
  quantity: string;
  amount: string;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Eyebrow>{label}</Eyebrow>
      <Text style={{ marginTop: 6, minHeight: 24, fontSize: 15, lineHeight: 24, fontVariant: ["tabular-nums"] }}>{value || "—"}</Text>
    </View>
  );
}

function useRefreshLists() {
  const { mutate } = useSWRConfig();
  return () => mutate((key) => typeof key === "string" && key.startsWith("/api/"));
}

function confirmDelete(receipt: Receipt, refresh: () => unknown, onError: (m: string) => void) {
  NativeAlert.alert("Delete this receipt?", "The receipt and its photo will be removed.", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete",
      style: "destructive",
      onPress: () =>
        void api(`/api/receipts/${receipt.id}`, { method: "DELETE" }).then(
          () => {
            void refresh();
            router.back();
          },
          (err) => onError(errorMessage(err, "Delete failed.")),
        ),
    },
  ]);
}

/** Read-only summary of a receipt, with the way into editing it. */
function Details({ receipt, categories, saved, onEdit }: { receipt: Receipt; categories: Category[]; saved: boolean; onEdit: () => void }) {
  const refresh = useRefreshLists();
  const [error, setError] = useState<string | null>(null);
  const category = categories.find((c) => c.id === receipt.categoryId)?.name ?? "Uncategorized";
  return (
    <View style={{ gap: 24 }}>
      <Row label="Merchant" value={receipt.merchant ?? ""} />
      <View style={{ flexDirection: "row", gap: 16 }}>
        <Row label="Date" value={receipt.purchaseDate ? formatDate(receipt.purchaseDate) : ""} />
        <Row label="Category" value={category} />
      </View>
      <View style={{ flexDirection: "row", gap: 16 }}>
        <Row label={`Total (${receipt.currency})`} value={receipt.totalCents === null ? "" : formatCents(receipt.totalCents, receipt.currency)} />
        <Row label="Tax" value={receipt.taxCents === null ? "" : formatCents(receipt.taxCents, receipt.currency)} />
      </View>

      <View>
        <Eyebrow>Items</Eyebrow>
        {receipt.items.length === 0 ? (
          <Text style={{ marginTop: 8, fontSize: 14, color: colors.muted }}>No items.</Text>
        ) : (
          <View style={{ marginTop: 8 }}>
            <View style={{ flexDirection: "row", paddingVertical: 4 }}>
              <Text style={{ flex: 1, fontSize: 12, color: colors.label }}>Description</Text>
              <Text style={{ width: 44, textAlign: "right", fontSize: 12, color: colors.label }}>Qty</Text>
              <Text style={{ width: 84, textAlign: "right", fontSize: 12, color: colors.label }}>Amount</Text>
            </View>
            {receipt.items.map((item, idx) => (
              <View key={idx} style={{ flexDirection: "row", paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, paddingRight: 8 }}>{item.description}</Text>
                <Text style={{ width: 44, textAlign: "right", fontSize: 14, fontVariant: ["tabular-nums"] }}>{item.quantity ?? ""}</Text>
                <Text style={{ width: 84, textAlign: "right", fontSize: 14, fontVariant: ["tabular-nums"] }}>{formatCents(item.amountCents, receipt.currency)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {receipt.notes ? (
        <View>
          <Eyebrow>Notes</Eyebrow>
          <Text style={{ marginTop: 6, fontSize: 15, lineHeight: 24 }}>{receipt.notes}</Text>
        </View>
      ) : null}

      {error && <ErrorText>{error}</ErrorText>}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <View style={{ minWidth: 120 }}>
            <Button label="Edit" icon="create-outline" onPress={onEdit} />
          </View>
          <Button label="Delete" icon="trash-outline" variant="ghost" onPress={() => confirmDelete(receipt, refresh, setError)} />
          {saved && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold }} />
              <Text style={{ fontSize: 13, color: colors.inkSecondary }}>Saved.</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function Editor({ receipt, categories, onSaved, onCancel }: { receipt: Receipt; categories: Category[]; onSaved: () => void; onCancel: () => void }) {
  const refresh = useRefreshLists();
  const [merchant, setMerchant] = useState(receipt.merchant ?? "");
  const [date, setDate] = useState(receipt.purchaseDate ?? "");
  const [total, setTotal] = useState(centsToInput(receipt.totalCents));
  const [tax, setTax] = useState(centsToInput(receipt.taxCents));
  const [categoryId, setCategoryId] = useState<string | null>(receipt.categoryId);
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    receipt.items.map((i) => ({ description: i.description, quantity: i.quantity === null ? "" : String(i.quantity), amount: centsToInput(i.amountCents) })),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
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
      return setMessage("Please enter amounts like 12.34.");
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setMessage("Enter the date as YYYY-MM-DD.");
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
      void refresh();
      onSaved();
    } catch (err) {
      setMessage(errorMessage(err, "Save failed."));
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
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
        <Eyebrow>Category</Eyebrow>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip label="Uncategorized" color="" selected={categoryId === null} onPress={() => setCategoryId(null)} />
          {categories.map((c) => (
            <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Eyebrow>Items</Eyebrow>
        {items.map((item, idx) => (
          <View key={idx} style={{ gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
            <Field label="Description" value={item.description} onChangeText={(v) => setItem(idx, { description: v })} />
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
              <View style={{ width: 72 }}>
                <Field label="Qty" value={item.quantity} onChangeText={(v) => setItem(idx, { quantity: v })} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Amount" value={item.amount} onChangeText={(v) => setItem(idx, { amount: v })} keyboardType="decimal-pad" />
              </View>
              <IconButton icon="close" label="Remove item" onPress={() => setItems(items.filter((_, i) => i !== idx))} size={18} />
            </View>
          </View>
        ))}
        <View style={{ alignSelf: "flex-start" }}>
          <Button label="Add item" icon="add" variant="quiet" onPress={() => setItems([...items, { description: "", quantity: "", amount: "" }])} />
        </View>
      </View>

      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />

      {message && <ErrorText>{message}</ErrorText>}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 20, gap: 12 }}>
        <Button label={saving ? "Saving…" : "Save changes"} onPress={save} busy={saving} />
        <Button label="Cancel" variant="quiet" onPress={onCancel} disabled={saving} />
        <Button label="Delete" icon="trash-outline" variant="ghost" onPress={() => confirmDelete(receipt, refresh, setMessage)} disabled={saving} />
      </View>
    </View>
  );
}

/** Read-only once a receipt was read successfully; straight to editing when there is nothing to show. */
function Body({ receipt, categories, onSaved }: { receipt: Receipt; categories: Category[]; onSaved: () => void }) {
  const [editing, setEditing] = useState(receipt.status !== "PROCESSED");
  const [saved, setSaved] = useState(false);
  if (editing) {
    return (
      <Editor
        receipt={receipt}
        categories={categories}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setSaved(true);
          setEditing(false);
          onSaved();
        }}
      />
    );
  }
  return <Details receipt={receipt} categories={categories} saved={saved} onEdit={() => { setSaved(false); setEditing(true); }} />;
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, mutate } = useSWR<{ receipt: Receipt }>(`/api/receipts/${id}`, {
    // Poll while the receipt is being read.
    refreshInterval: (latest) => (latest && (latest.receipt.status === "PENDING" || latest.receipt.status === "PROCESSING") ? 2000 : 0),
  });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories");

  if (error) {
    return (
      <Backdrop>
        <View style={{ padding: 16 }}>
          <ErrorText>{errorMessage(error)}</ErrorText>
        </View>
      </Backdrop>
    );
  }
  if (!data || !cats) {
    return (
      <Backdrop>
        <View style={{ padding: 16, gap: 16 }}>
          <Skeleton height={280} />
          <Skeleton height={320} />
        </View>
      </Backdrop>
    );
  }
  const { receipt } = data;
  const busy = receipt.status === "PENDING" || receipt.status === "PROCESSING";

  return (
    <Backdrop>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Stack.Screen options={{ title: "All receipts", headerStyle: { backgroundColor: colors.bgTop } }} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Card style={{ padding: 12, alignItems: "center", justifyContent: "center" }}>
            {receipt.imageUrl ? (
              <Image source={{ uri: receipt.imageUrl }} accessibilityLabel="Receipt photo" resizeMode="contain" style={{ width: "100%", height: 320, borderRadius: radius.sm }} />
            ) : (
              <Text style={{ paddingVertical: 64, fontSize: 14, color: colors.muted }}>No photo available.</Text>
            )}
          </Card>
          <Card>
            <View style={{ marginBottom: 24, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 24, lineHeight: 32, fontWeight: "600", letterSpacing: -0.24 }}>{receipt.merchant ?? "Receipt"}</Text>
                <StatusBadge status={receipt.status} />
              </View>
              <Text style={{ fontSize: 28, lineHeight: 36, fontWeight: "600", letterSpacing: -0.3, fontVariant: ["tabular-nums"] }}>{formatCents(receipt.totalCents, receipt.currency)}</Text>
            </View>
            {busy && (
              <View style={{ marginBottom: 16, flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold }} />
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.inkSecondary }}>Reading your receipt… this usually takes a few seconds.</Text>
              </View>
            )}
            {receipt.status === "FAILED" && receipt.error && (
              <View style={{ marginBottom: 24, flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bg }}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.inkSecondary} />
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.inkSecondary }}>{receipt.error}</Text>
              </View>
            )}
            {!busy && (
              // Re-mount when fresh data arrives after processing, so it opens in the right mode.
              <Body key={`${receipt.id}-${receipt.status}`} receipt={receipt} categories={cats.categories} onSaved={() => void mutate()} />
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </Backdrop>
  );
}
