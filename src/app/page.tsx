import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { AuthError, AuthLinks } from "@/components/landing/AuthLinks";
import { Coin, Sparkle } from "@/components/landing/Coin";
import { CoinBelt } from "@/components/landing/CoinBelt";
import { Faq } from "@/components/landing/Faq";
import { Features } from "@/components/landing/Features";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { CheckIcon, LockIcon, Logo } from "@/components/landing/Icons";
import { Preview } from "@/components/landing/Preview";
import { Scene } from "@/components/landing/Scene";
import { StickyNav } from "@/components/landing/StickyNav";
import { Trust } from "@/components/landing/Trust";

const PROOF = ["Point your camera at a receipt", "It fills in the details for you", "Your budgets update on their own"];

export default function Home() {
  return (
    <div className="mg-page flex min-h-screen flex-1 flex-col">
      {/* Nav: sticky, and picks up a surface and hairline once the page scrolls */}
      <StickyNav>
        <div className="mx-auto flex h-[72px] w-full max-w-[1120px] items-center justify-between px-6 sm:px-8">
          <Link href="/" className="mg-focus rounded-mg-sm" aria-label="Coinoisseur home">
            <Logo height={46} alt="" />
          </Link>
          <Suspense fallback={<div className="h-11" />}>
            <AuthLinks variant="nav" />
          </Suspense>
        </div>
      </StickyNav>

      <main className="flex-1">
        {/* Hero */}
        <section className="mg-glow mx-auto grid w-full max-w-[1120px] items-center gap-16 px-6 pb-8 pt-10 sm:px-8 lg:grid-cols-[1fr_minmax(0,540px)] lg:gap-12 lg:pb-10 lg:pt-16">
          <div>
            <Suspense fallback={null}>
              <AuthError />
            </Suspense>
            <h1 className="mg-rise text-[40px] font-semibold leading-[48px] tracking-[-0.02em] sm:text-[56px] sm:leading-[64px]">
              Snap a receipt. See where your money goes.
            </h1>
            <p
              className="mg-rise mt-5 max-w-[480px] text-base leading-7 text-mg-ink-2"
              style={{ "--mg-delay": "100ms" } as CSSProperties}
            >
              Coinoisseur reads your receipts, sorts the spending into categories and shows how you’re doing against the
              budgets you set. No typing, no spreadsheets.
            </p>
            <ul className="mg-rise mt-6 space-y-2.5" style={{ "--mg-delay": "180ms" } as CSSProperties}>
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
                No bank login needed. Your receipts stay private.
              </p>
            </div>
          </div>

          <Scene pause className="mg-rise pb-12 sm:pr-6 lg:pr-8" style={{ "--mg-delay": "320ms" } as CSSProperties}>
            <Preview />
          </Scene>
        </section>

        <CoinBelt />

        <Features />
        <HowItWorks />
        <Trust />
        <Faq />

        {/* Final call to action. The sign-in options live on the hosted login page, one click away. */}
        <section
          id="start"
          className="mg-defer mx-auto w-full max-w-[1120px] px-6 pb-24 pt-12 sm:px-8"
          style={{ "--h": "380px" } as CSSProperties}
          aria-labelledby="start-title"
        >
          <div className="relative flex flex-col gap-8 overflow-hidden rounded-mg-md border border-mg-border bg-mg-surface p-8 shadow-mg-card md:flex-row md:items-center md:gap-10 md:p-10">
            {/* A faint gold light behind the coin */}
            <div
              className="pointer-events-none absolute -left-10 top-1/2 size-[360px] -translate-y-1/2 rounded-full"
              style={{ background: "radial-gradient(circle, rgba(233,188,34,0.12), transparent 65%)" }}
              aria-hidden="true"
            />
            <Scene pause className="relative grid shrink-0 place-items-center self-center md:px-4">
              <Coin size={112} />
              <Sparkle className="-right-1 top-1" style={{ "--d": "0.4s" } as CSSProperties} />
              <Sparkle className="-left-2 bottom-5 scale-75" style={{ "--d": "2.1s" } as CSSProperties} />
              <Sparkle className="right-3 -bottom-1 scale-90" style={{ "--d": "3.3s" } as CSSProperties} />
            </Scene>
            <div className="relative flex-1">
              <h2 id="start-title" className="text-[28px] font-semibold leading-9 tracking-[-0.01em]">
                Try it on your next receipt
              </h2>
              <p className="mt-3 max-w-[500px] text-sm leading-5 text-mg-ink-2">
                Make an account, snap one receipt, and see what your budget looks like.              </p>
            </div>
            <div className="relative">
              <Suspense fallback={<div className="h-11 w-52" aria-hidden="true" />}>
                <AuthLinks variant="hero" />
              </Suspense>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-mg-border">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-2 px-6 py-8 text-xs leading-[18px] text-mg-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Logo height={32} />
          <p>© {new Date().getFullYear()} Roostware. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
