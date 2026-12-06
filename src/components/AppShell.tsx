"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { logout } from "@/lib/api";
import { useMe } from "@/lib/hooks";

const NAV = [
  { href: "/dashboard/", label: "Dashboard" },
  { href: "/receipts/", label: "Receipts" },
  { href: "/budgets/", label: "Budgets" },
];

/** Layout for signed-in pages: sends signed-out visitors to the landing page. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, isLoading, signedOut, error } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (signedOut) router.replace("/");
  }, [signedOut, router]);

  if (isLoading || signedOut) {
    return <div className="flex flex-1 items-center justify-center text-zinc-500">Loading…</div>;
  }
  if (error || !user) {
    return (
      <div className="flex flex-1 items-center justify-center text-red-600">
        Couldn&apos;t reach the server. Please refresh the page.
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
          <Link href="/dashboard/" className="text-lg font-semibold tracking-tight">
            Coinoisseur
          </Link>
          <nav className="flex gap-1 text-sm">
            {NAV.map((item) => {
              const active = pathname?.startsWith(item.href.replace(/\/$/, ""));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-zinc-500 sm:inline">{user.name ?? user.email}</span>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true);
                logout().catch(() => setSigningOut(false));
              }}
              className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
