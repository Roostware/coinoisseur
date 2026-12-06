"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import useSWR from "swr";
import type { Category, Receipt, ReceiptUpdate } from "../../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { api, fetcher } from "@/lib/api";
import { centsToInput, formatCents, parseMoney } from "@/lib/format";

const field =
  "mt-1 w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700";

interface ItemDraft {
  description: string;
  quantity: string;
  amount: string;
}

function ReceiptEditor({ receipt, categories, onSaved }: { receipt: Receipt; categories: Category[]; onSaved: () => void }) {
  const router = useRouter();
  const [merchant, setMerchant] = useState(receipt.merchant ?? "");
  const [date, setDate] = useState(receipt.purchaseDate ?? "");
  const [total, setTotal] = useState(centsToInput(receipt.totalCents));
  const [tax, setTax] = useState(centsToInput(receipt.taxCents));
  const [categoryId, setCategoryId] = useState(receipt.categoryId ?? "");
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [items, setItems] = useState<ItemDraft[]>(
    receipt.items.map((i) => ({
      description: i.description,
      quantity: i.quantity === null ? "" : String(i.quantity),
      amount: centsToInput(i.amountCents),
    })),
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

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
    if (
      Number.isNaN(totalCents) ||
      Number.isNaN(taxCents) ||
      parsedItems.some((i) => Number.isNaN(i.amountCents) || Number.isNaN(i.quantity))
    ) {
      setMessage("Please enter amounts like 12.34.");
      return;
    }
    const update: ReceiptUpdate = {
      merchant: merchant.trim() || null,
      purchaseDate: date || null,
      totalCents,
      taxCents,
      categoryId: categoryId || null,
      notes: notes.trim() || null,
      items: parsedItems,
    };
    setSaving(true);
    setMessage(null);
    try {
      await api(`/api/receipts/${receipt.id}`, { method: "PATCH", body: update });
      setMessage("Saved.");
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this receipt and its photo?")) return;
    await api(`/api/receipts/${receipt.id}`, { method: "DELETE" });
    router.push("/receipts/");
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className="block text-sm">
        Merchant
        <input className={field} value={merchant} onChange={(e) => setMerchant(e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm">
          Date
          <input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block text-sm">
          Category
          <select className={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Total ({receipt.currency})
          <input inputMode="decimal" className={field} value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
        <label className="block text-sm">
          Tax
          <input inputMode="decimal" className={field} value={tax} onChange={(e) => setTax(e.target.value)} />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">Items</legend>
        <div className="mt-2 space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_64px_96px_32px] gap-2">
              <input
                aria-label="Description"
                className={field + " mt-0"}
                value={item.description}
                onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)))}
              />
              <input
                aria-label="Quantity"
                inputMode="decimal"
                className={field + " mt-0"}
                value={item.quantity}
                onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, quantity: e.target.value } : it)))}
              />
              <input
                aria-label="Amount"
                inputMode="decimal"
                className={field + " mt-0"}
                value={item.amount}
                onChange={(e) => setItems(items.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it)))}
              />
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => setItems(items.filter((_, i) => i !== idx))}
                className="text-zinc-400 hover:text-red-600"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setItems([...items, { description: "", quantity: "", amount: "" }])}
          className="mt-2 text-sm text-zinc-600 underline dark:text-zinc-400"
        >
          Add item
        </button>
      </fieldset>

      <label className="block text-sm">
        Notes
        <textarea className={field} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => void remove()} className="text-sm text-red-600 hover:underline">
          Delete
        </button>
        {message && <span className="text-sm text-zinc-500">{message}</span>}
      </div>
    </form>
  );
}

function ReceiptView() {
  const id = useSearchParams().get("id");
  const { data, error, mutate } = useSWR<{ receipt: Receipt }>(id ? `/api/receipts/${id}` : null, fetcher, {
    // Poll while the receipt is being read by the processor.
    refreshInterval: (latest) =>
      latest && (latest.receipt.status === "PENDING" || latest.receipt.status === "PROCESSING") ? 2000 : 0,
  });
  const { data: cats } = useSWR<{ categories: Category[] }>("/api/categories", fetcher);

  if (!id) return <p className="text-sm text-red-600">No receipt selected.</p>;
  if (error) return <p className="text-sm text-red-600">{error.message}</p>;
  if (!data || !cats) return <p className="text-sm text-zinc-500">Loading…</p>;
  const { receipt } = data;
  const busy = receipt.status === "PENDING" || receipt.status === "PROCESSING";

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        {receipt.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL
          <img
            src={receipt.imageUrl}
            alt="Receipt photo"
            className="max-h-[70vh] w-full rounded-xl border border-zinc-200 object-contain dark:border-zinc-800"
          />
        )}
      </div>
      <div>
        <div className="mb-4 flex items-center gap-3">
          <h1 className="text-lg font-semibold">{receipt.merchant ?? "Receipt"}</h1>
          <StatusBadge status={receipt.status} />
          <span className="ml-auto text-lg tabular-nums">{formatCents(receipt.totalCents, receipt.currency)}</span>
        </div>
        {busy && <p className="mb-4 text-sm text-zinc-500">Reading your receipt… this usually takes a few seconds.</p>}
        {receipt.status === "FAILED" && receipt.error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {receipt.error}
          </p>
        )}
        {!busy && (
          // Re-mount the editor when fresh data arrives after processing.
          <ReceiptEditor
            key={`${receipt.id}-${receipt.status}`}
            receipt={receipt}
            categories={cats.categories}
            onSaved={() => void mutate()}
          />
        )}
      </div>
    </div>
  );
}

export default function ReceiptViewPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <ReceiptView />
      </Suspense>
    </AppShell>
  );
}
