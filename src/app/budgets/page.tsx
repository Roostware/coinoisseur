"use client";

import { useState } from "react";
import useSWR from "swr";
import type { Category, MonthSummary } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { PlusIcon, TrashIcon } from "@/components/landing/Icons";
import { api, fetcher } from "@/lib/api";
import { centsToInput, currentMonth, formatCents, monthLabel, parseMoney } from "@/lib/format";

function CategoryRow({ category, spentCents, onChange }: { category: Category; spentCents: number; onChange: () => void }) {
  const [limit, setLimit] = useState(centsToInput(category.monthlyLimitCents));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = limit !== centsToInput(category.monthlyLimitCents);
  const cap = category.monthlyLimitCents;
  const ratio = cap ? spentCents / cap : 0;

  async function save() {
    const cents = parseMoney(limit);
    if (Number.isNaN(cents) || (cents !== null && cents < 0)) {
      setError("Enter an amount like 250.00");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await api(`/api/categories/${category.id}`, { method: "PATCH", body: { monthlyLimitCents: cents } });
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${category.name}"? Its receipts become uncategorized.`)) return;
    await api(`/api/categories/${category.id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <li className="mg-card p-5">
      <form
        className="flex flex-wrap items-center gap-x-4 gap-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty) void save();
        }}
      >
        <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} aria-hidden="true" />
        <span className="min-w-[120px] flex-1 text-base font-semibold leading-6 text-mg-ink">{category.name}</span>
        <label className="flex items-center gap-3 text-[13px] leading-[18px] text-mg-muted">
          Monthly budget
          <input
            inputMode="decimal"
            placeholder="No limit"
            aria-label={`${category.name} monthly budget`}
            className="mg-input w-32"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <div className="flex items-center gap-1">
          {dirty && (
            <button type="submit" disabled={saving} className="mg-btn mg-btn-primary disabled:opacity-60">
              {saving ? "Saving…" : "Save"}
            </button>
          )}
          <button type="button" onClick={() => void remove()} className="mg-icon-btn" aria-label={`Delete ${category.name}`} title="Delete">
            <TrashIcon size={18} />
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-[18px] text-mg-ink-2">
          <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
          {error}
        </p>
      )}
      {cap ? (
        <div className="mt-4">
          <div className="h-1.5 rounded-mg-xs bg-mg-track">
            <div
              className={`h-full rounded-mg-xs ${ratio > 1 ? "bg-mg-danger" : "bg-mg-gold"}`}
              style={{ width: `${Math.min(100, ratio * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-xs leading-[18px] text-mg-muted">
            {formatCents(spentCents)} spent so far this month ·{" "}
            {ratio > 1 ? `${formatCents(spentCents - cap)} over` : `${formatCents(cap - spentCents)} left`}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-xs leading-[18px] text-mg-muted">No limit set. {formatCents(spentCents)} spent this month.</p>
      )}
    </li>
  );
}

export default function BudgetsPage() {
  const month = currentMonth();
  const { data, error, mutate } = useSWR<{ categories: Category[] }>("/api/categories", fetcher);
  const { data: summary } = useSWR<{ summary: MonthSummary }>(`/api/summary?month=${month}`, fetcher);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#e9bc22");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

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
      setAddError(err instanceof Error ? err.message : "Couldn't add the category.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <AppShell>
      <h1 className="text-2xl font-semibold leading-8 tracking-[-0.01em]">Budgets</h1>
      <p className="mt-1 max-w-[560px] text-sm leading-5 text-mg-muted">
        Set a monthly limit for each category. Leave it empty for no limit.
        {totalLimit > 0 && ` Together your limits add up to ${formatCents(totalLimit)} a month.`} Spending shown is for{" "}
        {monthLabel(month)}.
      </p>
      {error && (
        <p role="alert" className="mt-4 text-sm text-mg-ink-2">
          <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
          {error.message}
        </p>
      )}
      <ul className="mt-6 grid gap-4 lg:grid-cols-2">
        {!data &&
          [0, 1, 2, 3].map((i) => <li key={i} className="mg-skeleton h-[112px]" aria-hidden="true" />)}
        {data?.categories.map((c) => (
          <CategoryRow
            key={`${c.id}-${c.monthlyLimitCents}`}
            category={c}
            spentCents={spentBy.get(c.id) ?? 0}
            onChange={() => {
              void mutate();
            }}
          />
        ))}
      </ul>

      <form
        className="mg-card mt-6 flex flex-wrap items-center gap-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <h2 className="mr-2 text-base font-semibold leading-6">New category</h2>
        <input
          type="color"
          aria-label="Category color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="mg-focus h-11 w-11 cursor-pointer rounded-mg-sm border border-mg-control bg-mg-bg p-1"
        />
        <input
          placeholder="Name"
          aria-label="Category name"
          className="mg-input w-56"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" disabled={adding || !name.trim()} className="mg-btn mg-btn-ghost disabled:opacity-50">
          <PlusIcon size={16} />
          Add category
        </button>
        {addError && <span className="text-[13px] leading-[18px] text-mg-ink-2">{addError}</span>}
      </form>
    </AppShell>
  );
}
