"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import useSWR from "swr";
import type { Category, Receipt, ReceiptUpdate } from "../../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { AlertIcon, ChevronLeftIcon, CloseIcon, PlusIcon, TrashIcon } from "@/components/landing/Icons";
import { api, fetcher } from "@/lib/api";
import { centsToInput, formatCents, formatDate, parseMoney } from "@/lib/format";

interface ItemDraft {
  description: string;
  quantity: string;
  amount: string;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mg-eyebrow">{label}</span>
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="mg-eyebrow">{label}</dt>
      <dd className="mt-1.5 min-h-[24px] text-[15px] leading-6 tabular-nums">{value || "—"}</dd>
    </div>
  );
}

/** Read-only summary of a receipt, with the way into editing it. */
function ReceiptDetails({
  receipt,
  categories,
  saved,
  onEdit,
}: {
  receipt: Receipt;
  categories: Category[];
  saved: boolean;
  onEdit: () => void;
}) {
  const router = useRouter();
  const category = categories.find((c) => c.id === receipt.categoryId)?.name ?? "Uncategorized";

  async function remove() {
    if (!window.confirm("Delete this receipt and its photo?")) return;
    await api(`/api/receipts/${receipt.id}`, { method: "DELETE" });
    router.push("/receipts/");
  }

  return (
    <div className="space-y-6">
      <dl className="space-y-6">
        <Row label="Merchant" value={receipt.merchant ?? ""} />
        <div className="grid grid-cols-2 gap-4">
          <Row label="Date" value={receipt.purchaseDate ? formatDate(receipt.purchaseDate) : ""} />
          <Row label="Category" value={category} />
          <Row label={`Total (${receipt.currency})`} value={receipt.totalCents === null ? "" : formatCents(receipt.totalCents, receipt.currency)} />
          <Row label="Tax" value={receipt.taxCents === null ? "" : formatCents(receipt.taxCents, receipt.currency)} />
        </div>
      </dl>

      <section aria-labelledby="items-heading">
        <h2 id="items-heading" className="mg-eyebrow">
          Items
        </h2>
        {receipt.items.length === 0 ? (
          <p className="mt-2 text-sm text-mg-muted">No items.</p>
        ) : (
          <table className="mt-2 w-full text-left text-sm leading-5">
            <thead>
              <tr className="text-xs leading-4 text-mg-label">
                <th scope="col" className="py-1 pr-2 font-normal">Description</th>
                <th scope="col" className="w-14 py-1 pr-2 text-right font-normal">Qty</th>
                <th scope="col" className="w-24 py-1 text-right font-normal">Amount</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item, idx) => (
                <tr key={idx} className="border-t border-mg-border">
                  <td className="py-2 pr-2">{item.description}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{item.quantity ?? ""}</td>
                  <td className="py-2 text-right tabular-nums">{formatCents(item.amountCents, receipt.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {receipt.notes && (
        <div>
          <p className="mg-eyebrow">Notes</p>
          <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-6">{receipt.notes}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-mg-border pt-5">
        <button type="button" onClick={onEdit} className="mg-btn mg-btn-primary">
          Edit
        </button>
        <button type="button" onClick={() => void remove()} className="mg-btn mg-btn-ghost">
          <TrashIcon size={16} />
          Delete
        </button>
        {saved && (
          <span role="status" className="flex items-center gap-2 text-[13px] leading-[18px] text-mg-ink-2">
            <span className="size-2 rounded-full bg-mg-gold" aria-hidden="true" />
            Saved.
          </span>
        )}
      </div>
    </div>
  );
}

function ReceiptEditor({
  receipt,
  categories,
  onSaved,
  onCancel,
}: {
  receipt: Receipt;
  categories: Category[];
  onSaved: () => void;
  onCancel: () => void;
}) {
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
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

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
      setMessage({ text: "Please enter amounts like 12.34.", ok: false });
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
      onSaved();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Save failed.", ok: false });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this receipt and its photo?")) return;
    await api(`/api/receipts/${receipt.id}`, { method: "DELETE" });
    router.push("/receipts/");
  }

  const setItem = (idx: number, patch: Partial<ItemDraft>) =>
    setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label="Merchant">
        <input className="mg-input" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Date">
          <input type="date" className="mg-input [color-scheme:dark]" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Category">
          <select className="mg-input [color-scheme:dark]" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Total (${receipt.currency})`}>
          <input inputMode="decimal" className="mg-input tabular-nums" value={total} onChange={(e) => setTotal(e.target.value)} />
        </Field>
        <Field label="Tax">
          <input inputMode="decimal" className="mg-input tabular-nums" value={tax} onChange={(e) => setTax(e.target.value)} />
        </Field>
      </div>

      <fieldset>
        <legend className="mg-eyebrow">Items</legend>
        <div className="mt-2 space-y-2">
          {items.length > 0 && (
            <div className="grid grid-cols-[1fr_56px_88px_44px] gap-2 text-xs leading-4 text-mg-label sm:grid-cols-[1fr_72px_104px_44px]" aria-hidden="true">
              <span>Description</span>
              <span>Qty</span>
              <span>Amount</span>
              <span />
            </div>
          )}
          {items.map((item, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_56px_88px_44px] gap-2 sm:grid-cols-[1fr_72px_104px_44px]">
              <input aria-label="Description" className="mg-input" value={item.description} onChange={(e) => setItem(idx, { description: e.target.value })} />
              <input aria-label="Quantity" inputMode="decimal" className="mg-input px-2 tabular-nums" value={item.quantity} onChange={(e) => setItem(idx, { quantity: e.target.value })} />
              <input aria-label="Amount" inputMode="decimal" className="mg-input px-2 tabular-nums" value={item.amount} onChange={(e) => setItem(idx, { amount: e.target.value })} />
              <button type="button" aria-label="Remove item" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="mg-icon-btn">
                <CloseIcon size={16} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setItems([...items, { description: "", quantity: "", amount: "" }])}
          className="mg-btn mg-btn-quiet mt-2 -ml-3 text-[13px]"
        >
          <PlusIcon size={14} />
          Add item
        </button>
      </fieldset>

      <Field label="Notes">
        <textarea className="mg-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      <div className="flex flex-wrap items-center gap-3 border-t border-mg-border pt-5">
        <button type="submit" disabled={saving} className="mg-btn mg-btn-primary disabled:opacity-60">
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="mg-btn mg-btn-quiet">
          Cancel
        </button>
        <button type="button" onClick={() => void remove()} className="mg-btn mg-btn-ghost">
          <TrashIcon size={16} />
          Delete
        </button>
        {message && (
          <span role="status" className="flex items-center gap-2 text-[13px] leading-[18px] text-mg-ink-2">
            <span className={`size-2 rounded-full ${message.ok ? "bg-mg-gold" : "bg-mg-danger"}`} aria-hidden="true" />
            {message.text}
          </span>
        )}
      </div>
    </form>
  );
}

/** Read-only once a receipt was read successfully; straight to editing when there is nothing to show. */
function ReceiptBody({ receipt, categories, onSaved }: { receipt: Receipt; categories: Category[]; onSaved: () => void }) {
  const [editing, setEditing] = useState(receipt.status !== "PROCESSED");
  const [saved, setSaved] = useState(false);
  if (editing) {
    return (
      <ReceiptEditor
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
  return (
    <ReceiptDetails
      receipt={receipt}
      categories={categories}
      saved={saved}
      onEdit={() => {
        setSaved(false);
        setEditing(true);
      }}
    />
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

  if (!id) return <p className="text-sm text-mg-ink-2">No receipt selected.</p>;
  if (error)
    return (
      <p role="alert" className="text-sm text-mg-ink-2">
        <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
        {error.message}
      </p>
    );
  if (!data || !cats)
    return (
      <div className="grid gap-6 lg:grid-cols-2" aria-hidden="true">
        <div className="mg-skeleton h-[420px]" />
        <div className="mg-skeleton h-[420px]" />
      </div>
    );
  const { receipt } = data;
  const busy = receipt.status === "PENDING" || receipt.status === "PROCESSING";

  return (
    <div>
      <Link href="/receipts/" className="mg-focus -ml-2 inline-flex min-h-[44px] items-center gap-1 rounded-mg-sm px-2 text-[13px] leading-[18px] text-mg-ink-2 hover:bg-mg-hover">
        <ChevronLeftIcon size={16} />
        All receipts
      </Link>
      <div className="mt-2 grid gap-6 lg:grid-cols-2 lg:gap-8">
        <div className="mg-card flex items-center justify-center p-3 lg:sticky lg:top-24 lg:self-start">
          {receipt.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL
            <img
              src={receipt.imageUrl}
              alt="Receipt photo"
              className="max-h-[75vh] w-full rounded-mg-sm object-contain"
            />
          ) : (
            <p className="py-24 text-sm text-mg-muted">No photo available.</p>
          )}
        </div>
        <div className="mg-card">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 truncate text-2xl font-semibold leading-8 tracking-[-0.01em]">{receipt.merchant ?? "Receipt"}</h1>
            <StatusBadge status={receipt.status} />
            <span className="ml-auto text-[28px] font-semibold leading-9 tracking-[-0.01em] tabular-nums">
              {formatCents(receipt.totalCents, receipt.currency)}
            </span>
          </div>
          {busy && (
            <p role="status" className="mb-4 flex items-center gap-2 text-sm leading-5 text-mg-ink-2">
              <span className="size-2 rounded-full bg-mg-gold motion-safe:animate-pulse" aria-hidden="true" />
              Reading your receipt… this usually takes a few seconds.
            </p>
          )}
          {receipt.status === "FAILED" && receipt.error && (
            <p className="mb-6 flex items-start gap-3 rounded-mg-sm border border-mg-border-strong bg-mg-bg p-3 text-sm leading-5 text-mg-ink-2">
              <AlertIcon size={18} />
              {receipt.error}
            </p>
          )}
          {!busy && (
            // Re-mount when fresh data arrives after processing, so it opens in the right mode.
            <ReceiptBody
              key={`${receipt.id}-${receipt.status}`}
              receipt={receipt}
              categories={cats.categories}
              onSaved={() => void mutate()}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function ReceiptViewPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-sm text-mg-muted">Loading…</p>}>
        <ReceiptView />
      </Suspense>
    </AppShell>
  );
}
