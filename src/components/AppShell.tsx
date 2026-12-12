"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { logout } from "@/lib/api";
import { useMe } from "@/lib/hooks";
import { ScanButton, useReceiptUpload } from "@/components/ReceiptUploader";
import { CameraIcon, DashboardIcon, GaugeIcon, LogOutIcon, Logo, ReceiptIcon } from "@/components/landing/Icons";

const NAV = [
  { href: "/dashboard/", label: "Dashboard", icon: DashboardIcon },
  { href: "/receipts/", label: "Receipts", icon: ReceiptIcon },
  { href: "/budgets/", label: "Budgets", icon: GaugeIcon },
];

/**
 * Layout for signed-in pages: Midnight Gold header on larger screens, a bottom tab bar with a
 * centered scan button on phones. Sends signed-out visitors to the landing page.
 * `wide` lets data-heavy pages (the dashboard) use more of a large screen.
 */
export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { user, isLoading, signedOut, error } = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const scan = useReceiptUpload();

  useEffect(() => {
    if (signedOut) router.replace("/");
  }, [signedOut, router]);

  if (isLoading || signedOut) {
    return (
      <div className="mg-page flex min-h-screen flex-1 items-center justify-center text-sm text-mg-muted">
        <span className="mr-3 size-2 rounded-full bg-mg-gold motion-safe:animate-pulse" aria-hidden="true" />
        Loading…
      </div>
    );
  }
  if (error || !user) {
    return (
      <div className="mg-page flex min-h-screen flex-1 items-center justify-center px-6 text-center text-sm text-mg-ink-2">
        <p>
          <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
          Couldn&apos;t reach the server. Please refresh the page.
        </p>
      </div>
    );
  }

  const displayName = user.name ?? user.email ?? "Account";
  const initial = displayName.trim().charAt(0).toUpperCase();
  const isActive = (href: string) => pathname?.startsWith(href.replace(/\/$/, ""));

  function signOut() {
    setSigningOut(true);
    logout().catch(() => setSigningOut(false));
  }

  return (
    <div className="mg-page flex min-h-screen flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-mg-border bg-mg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center gap-4 px-4 sm:gap-6 sm:px-8 lg:px-10">
          <Link href="/dashboard/" className="mg-focus shrink-0 rounded-mg-sm" aria-label="Coinoisseur dashboard">
            <Logo height={34} alt="" priority />
          </Link>
          <nav aria-label="Main" className="hidden gap-1 sm:flex">
            {NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`mg-focus inline-flex min-h-[40px] items-center gap-2 rounded-mg-sm border px-3 text-sm font-medium leading-5 transition-colors ${
                    active
                      ? "border-mg-ring bg-mg-wash text-mg-ink"
                      : "border-transparent text-mg-ink-2 hover:bg-mg-hover"
                  }`}
                >
                  <item.icon size={16} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ScanButton
              onUpload={(f) => void scan.upload(f)}
              working={scan.working}
              className="hidden sm:inline-flex"
            />
            <span
              className="hidden size-9 shrink-0 place-items-center rounded-full border border-mg-gold/25 bg-mg-wash text-sm font-semibold text-mg-gold sm:grid"
              aria-hidden="true"
            >
              {initial}
            </span>
            <span className="hidden max-w-[180px] truncate text-sm leading-5 text-mg-ink-2 lg:inline">{displayName}</span>
            <button
              type="button"
              disabled={signingOut}
              onClick={signOut}
              className="mg-icon-btn disabled:opacity-50"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOutIcon size={18} />
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto w-full flex-1 px-4 pb-28 pt-6 sm:px-8 sm:pb-16 sm:pt-10 lg:px-10 ${
          wide ? "max-w-[1600px]" : "max-w-[1120px]"
        }`}
      >
        {children}
      </main>

      {scan.error && (
        <div
          role="alert"
          className="mg-tooltip fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 sm:bottom-6 sm:left-auto sm:right-8 sm:mx-0"
          style={{ pointerEvents: "auto" }}
        >
          <span className="size-2 shrink-0 rounded-full bg-mg-danger" aria-hidden="true" />
          <span className="flex-1">{scan.error}</span>
          <button type="button" onClick={scan.clearError} className="text-mg-muted underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Phone navigation: three tabs with the scan action in the middle. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-[1fr_1fr_auto_1fr] items-end border-t border-mg-border bg-mg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur sm:hidden"
      >
        {[NAV[0]!, NAV[1]!].map((item) => (
          <TabLink key={item.href} item={item} active={!!isActive(item.href)} />
        ))}
        <ScanButton
          onUpload={(f) => void scan.upload(f)}
          working={scan.working}
          aria-label="Scan receipt"
          className="mx-3 -mt-6 min-h-[56px]! w-14! rounded-full! px-0!"
        >
          <CameraIcon size={24} />
        </ScanButton>
        <TabLink item={NAV[2]!} active={!!isActive(NAV[2]!.href)} />
      </nav>
    </div>
  );
}

function TabLink({ item, active }: { item: (typeof NAV)[number]; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`mg-focus flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-mg-sm text-[11px] leading-[14px] ${
        active ? "text-mg-gold" : "text-mg-muted"
      }`}
    >
      <item.icon size={20} />
      {item.label}
    </Link>
  );
}
