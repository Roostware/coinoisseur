import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { AuthError, AuthLinks } from "@/components/landing/AuthLinks";
import { Faq } from "@/components/landing/Faq";
import { Features } from "@/components/landing/Features";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { CheckIcon, LockIcon, Logo } from "@/components/landing/Icons";
import { Preview } from "@/components/landing/Preview";
import { Trust } from "@/components/landing/Trust";

const PROOF = [
  "Gets the store, date, line items and total",
  "Files it under groceries, dining or a category of your own",
  "Misread something? Fix it in a couple of taps",
];

export default function Home() {
  return (
    <div className="mg-page flex min-h-screen flex-1 flex-col">
      {/* Nav: sticky, and picks up a surface and hairline once the page scrolls */}
      <header className="mg-nav">
        <div className="mx-auto flex h-[72px] w-full max-w-[1120px] items-center justify-between px-6 sm:px-8">
          <Link href="/" className="mg-focus rounded-mg-sm" aria-label="Coinoisseur home">
            <Logo />
          </Link>
          <Suspense fallback={<div className="h-11" />}>
            <AuthLinks variant="nav" />
          </Suspense>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mg-glow mx-auto grid w-full max-w-[1120px] items-center gap-16 px-6 pb-24 pt-10 sm:px-8 lg:grid-cols-[1fr_minmax(0,540px)] lg:gap-12 lg:pb-32 lg:pt-16">
          <div>
            <Suspense fallback={null}>
              <AuthError />
            </Suspense>
            <h1 className="mg-rise text-[40px] font-semibold leading-[48px] tracking-[-0.02em] sm:text-[56px] sm:leading-[64px]">
              Stop typing in receipts
            </h1>
            <p
              className="mg-rise mt-5 max-w-[480px] text-base leading-7 text-mg-ink-2"
              style={{ "--mg-delay": "100ms" } as CSSProperties}
            >
              Take a photo and Coinoisseur reads the receipt, sorts it into a category, and keeps a running tally against
              the budgets you set.
            </p>
            <ul
              className="mg-rise mt-6 space-y-2.5"
              style={{ "--mg-delay": "180ms" } as CSSProperties}
            >
              {PROOF.map((p) => (
                <li key={p} className="flex items-center gap-3 text-sm leading-5 text-mg-ink-2">
                  <span className="grid size-4 shrink-0 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
                    <CheckIcon size={11} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <div className="mg-rise mt-8" style={{ "--mg-delay": "260ms" } as CSSProperties}>
              <Suspense
                fallback={
                  <div className="flex flex-col gap-3 sm:flex-row" aria-hidden="true">
                    <div className="h-11 w-52 rounded-mg-sm bg-mg-track" />
                  </div>
                }
              >
                <AuthLinks variant="hero" />
              </Suspense>
              <p className="mt-4 flex items-center gap-2 text-[13px] leading-[18px] text-mg-muted">
                <LockIcon size={14} />
                Quick sign-in, and your receipts stay private.
              </p>
            </div>
          </div>

          <div className="mg-rise pb-12 sm:pr-6 lg:pr-8" style={{ "--mg-delay": "320ms" } as CSSProperties}>
            <Preview />
          </div>
        </section>

        <Features />
        <HowItWorks />
        <Trust />
        <Faq />

        {/* Final call to action. The sign-in options live on the hosted login page, one click away. */}
        <section
          id="start"
          className="mx-auto w-full max-w-[1120px] px-6 pb-24 pt-12 sm:px-8"
          aria-labelledby="start-title"
        >
          <div className="flex flex-col gap-8 rounded-mg-md border border-mg-border bg-mg-surface p-8 shadow-mg-card md:flex-row md:items-center md:justify-between md:p-10">
            <div>
              <h2 id="start-title" className="text-[28px] font-semibold leading-9 tracking-[-0.01em]">
                Try it on your next receipt
              </h2>
              <p className="mt-3 max-w-[440px] text-sm leading-5 text-mg-ink-2">
                Make an account, snap one receipt, and see what your budget looks like.
              </p>
            </div>
            <Suspense fallback={<div className="h-11 w-52" aria-hidden="true" />}>
              <AuthLinks variant="hero" />
            </Suspense>
          </div>
        </section>
      </main>

      <footer className="border-t border-mg-border">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-2 px-6 py-8 text-xs leading-[18px] text-mg-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Logo size={20} />
          <p>© {new Date().getFullYear()} Roostware. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
