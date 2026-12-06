"use client";

import { useState } from "react";
import useSWR from "swr";
import type { Category } from "../../../shared/types";
import { AppShell } from "@/components/AppShell";
import { api, fetcher } from "@/lib/api";
import { centsToInput, parseMoney } from "@/lib/format";

const input = "rounded-md border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700";

function CategoryRow({ category, onChange }: { category: Category; onChange: () => void }) {
  const [limit, setLimit] = useState(centsToInput(category.monthlyLimitCents));
  const [error, setError] = useState<string | null>(null);
  const dirty = limit !== centsToInput(category.monthlyLimitCents);

  async function save() {
    const cents = parseMoney(limit);
    if (Number.isNaN(cents) || (cents !== null && cents < 0)) {
      setError("Enter an amount like 250.00");
      return;
    }
    setError(null);
    await api(`/api/categories/${category.id}`, { method: "PATCH", body: { monthlyLimitCents: cents } });
    onChange();
  }

  async function remove() {
    if (!window.confirm(`Delete "${category.name}"? Its receipts become uncategorized.`)) return;
    await api(`/api/categories/${category.id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: category.color }} />
      <span className="w-36 font-medium">{category.name}</span>
      <label className="flex items-center gap-2 text-sm text-zinc-500">
        Monthly budget
        <input
          inputMode="decimal"
          placeholder="No limit"
          className={`${input} w-28`}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
      </label>
      {dirty && (
        <button type="button" onClick={() => void save()} className="text-sm font-medium underline">
          Save
        </button>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
      <button type="button" onClick={() => void remove()} className="ml-auto text-sm text-zinc-400 hover:text-red-600">
        Delete
      </button>
    </li>
  );
}

export default function BudgetsPage() {
  const { data, error, mutate } = useSWR<{ categories: Category[] }>("/api/categories", fetcher);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#0ea5e9");
  const [adding, setAdding] = useState(false);

  async function add() {
    if (!name.trim()) return;
    setAdding(true);
    try {
      await api("/api/categories", { method: "POST", body: { name: name.trim(), color } });
      setName("");
      await mutate();
    } finally {
      setAdding(false);
    }
  }

  return (
    <AppShell>
      <h1 className="text-lg font-semibold">Budgets</h1>
      <p className="mt-1 text-sm text-zinc-500">Set a monthly limit for each category. Leave it empty for no limit.</p>
      {error && <p className="mt-4 text-sm text-red-600">{error.message}</p>}
      <ul className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
        {data?.categories.map((c) => (
          <CategoryRow key={`${c.id}-${c.monthlyLimitCents}`} category={c} onChange={() => void mutate()} />
        ))}
      </ul>
      <form
        className="mt-6 flex items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          type="color"
          aria-label="Category color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="h-9 w-9 rounded"
        />
        <input
          placeholder="New category"
          className={`${input} w-48`}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          disabled={adding || !name.trim()}
          className="rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Add
        </button>
      </form>
    </AppShell>
  );
}
