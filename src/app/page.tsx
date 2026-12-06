import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { AuthError, AuthLinks } from "@/components/landing/AuthLinks";
import { GaugeIcon, LockIcon, Logo, ScanIcon, TagIcon } from "@/components/landing/Icons";
import { Preview } from "@/components/landing/Preview";
import { SignIn } from "./SignIn";

const FEATURES: Array<{ icon: ReactNode; title: string; body: string }> = [
  {
    icon: <ScanIcon size={18} />,
    title: "Reads every receipt",
    body: "Upload a photo and Coinoisseur pulls out the merchant, date, line items and total. Correct anything it misses.",
  },
  {
    icon: <TagIcon size={18} />,
    title: "Files it for you",
    body: "Each receipt lands in a category, so groceries, dining and the rest add up on their own.",
  },
  {
    icon: <GaugeIcon size={18} />,
    title: "Keeps you on budget",
    body: "Set a monthly limit per category and watch the meter fill as the month goes on.",
  },
];

const STEPS = [
  { title: "Snap", body: "Take a photo of the receipt, or upload one you already have." },
  { title: "Confirm", body: "Check what we read and fix anything that looks off." },
  { title: "Follow", body: "See the month take shape against the budgets you set." },
];

export default function Home() {
  return (
    <div className="mg-page flex min-h-screen flex-1 flex-col">
      {/* Nav */}
      <header className="mx-auto flex h-[72px] w-full max-w-[1120px] items-center justify-between px-6 sm:px-8">
        <Link href="/" className="mg-focus rounded-mg-sm" aria-label="Coinoisseur home">
          <Logo />
        </Link>
        <Suspense fallback={<div className="h-11" />}>
          <AuthLinks variant="nav" />
        </Suspense>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-[1120px] items-center gap-16 px-6 pb-24 pt-10 sm:px-8 lg:grid-cols-[1fr_minmax(0,540px)] lg:gap-12 lg:pb-32 lg:pt-16">
          <div>
            <Suspense fallback={null}>
              <AuthError />
            </Suspense>
            <p
              className="mg-rise inline-flex items-center gap-2 rounded-mg-sm border border-mg-border-strong px-3 py-1 text-xs leading-[18px] text-mg-ink-2"
            >
              <span className="size-1.5 rounded-full bg-mg-gold" aria-hidden="true" />
              Receipts to budgets
            </p>
            <h1
              className="mg-rise mt-5 text-[40px] font-semibold leading-[48px] tracking-[-0.02em] sm:text-[56px] sm:leading-[64px]"
              style={{ "--mg-delay": "80ms" } as CSSProperties}
            >
              Know where every dollar went
            </h1>
            <p
              className="mg-rise mt-5 max-w-[480px] text-base leading-7 text-mg-ink-2"
              style={{ "--mg-delay": "160ms" } as CSSProperties}
            >
              Snap your receipts and Coinoisseur turns them into a budget you can actually follow. No spreadsheets, no
              manual entry, no guessing at the end of the month.
            </p>
            <div className="mg-rise mt-8" style={{ "--mg-delay": "240ms" } as CSSProperties}>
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
                Sign in with Google, Apple, Microsoft or email
              </p>
            </div>
          </div>

          <div className="mg-rise pb-12 sm:pr-6 lg:pr-8" style={{ "--mg-delay": "320ms" } as CSSProperties}>
            <Preview />
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="features-title">
          <h2 id="features-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
            Less typing, more clarity
          </h2>
          <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
            Everything between the till and your budget happens for you.
          </p>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-mg-md border border-mg-border bg-mg-surface p-6 shadow-mg-card">
                <span className="grid size-9 place-items-center rounded-mg-sm border border-mg-gold/25 bg-mg-wash text-mg-gold">
                  {f.icon}
                </span>
                <h3 className="mt-5 text-base font-semibold leading-6">{f.title}</h3>
                <p className="mt-2 text-sm leading-5 text-mg-ink-2">{f.body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section className="mx-auto w-full max-w-[1120px] px-6 py-16 sm:px-8" aria-labelledby="how-title">
          <h2 id="how-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
            From the till to the dashboard in three steps
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative border-t border-mg-border-strong pt-6">
                <span className="absolute -top-px left-0 h-px w-12 bg-mg-gold" aria-hidden="true" />
                <p className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label">
                  Step {i + 1}
                </p>
                <h3 className="mt-2 text-[28px] font-semibold leading-9 tracking-[-0.01em]">{s.title}</h3>
                <p className="mt-2 max-w-[300px] text-sm leading-5 text-mg-ink-2">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Final call to action with the full sign-in card */}
        <section
          id="start"
          className="mx-auto grid w-full max-w-[1120px] items-center gap-10 px-6 pb-24 pt-12 sm:px-8 md:grid-cols-2"
          aria-labelledby="start-title"
        >
          <div>
            <h2 id="start-title" className="text-[28px] font-semibold leading-9 tracking-[-0.01em]">
              Start with your next receipt
            </h2>
            <p className="mt-3 max-w-[420px] text-sm leading-5 text-mg-ink-2">
              Create an account, upload a receipt and watch your first budget take shape.
            </p>
          </div>
          <div className="w-full max-w-[400px] rounded-mg-md border border-mg-border bg-mg-surface p-6 shadow-mg-card md:justify-self-end">
            <h3 className="mb-5 text-base font-semibold leading-6">Sign in or create an account</h3>
            <Suspense fallback={<div className="h-[300px]" aria-hidden="true" />}>
              <SignIn />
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
