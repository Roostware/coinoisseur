import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/landing/Icons";

/** Page frame for sign-in, sign-up and password reset: coin background, logo, and a card. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div
      className="mg-page relative flex min-h-screen flex-col items-center px-4 py-10 sm:justify-center"
      style={{ backgroundImage: "url(/auth-bg.svg)", backgroundSize: "cover", backgroundPosition: "center" }}
    >
      <Link href="/" className="mg-focus mb-8 rounded-mg-sm" aria-label="Coinoisseur home">
        <Logo height={44} alt="" priority />
      </Link>
      <main className="w-full max-w-[420px] rounded-mg-md border border-mg-border-strong bg-mg-surface p-6 shadow-[var(--mg-shadow-card)] sm:p-8">
        <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em]">{title}</h1>
        {subtitle ? <p className="mt-2 text-[14px] leading-5 text-mg-ink-2">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </main>
      <p className="mt-6 text-[12px] leading-4 text-mg-label">A Roostware product</p>
    </div>
  );
}
