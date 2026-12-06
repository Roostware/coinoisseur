import type { CSSProperties, ReactNode } from "react";
import { MiniCoin } from "./Coin";
import { CheckIcon } from "./Icons";

/** Three steps, each with a small illustration drawn from the product's own marks. */

function Corner({ pos }: { pos: string }) {
  return <span className={`mg-bracket absolute size-4 border-mg-gold ${pos}`} />;
}

function SnapVisual() {
  return (
    <div className="relative grid h-[148px] place-items-center rounded-mg-sm bg-mg-bg">
      <Corner pos="left-6 top-5 rounded-tl-mg-sm border-l-2 border-t-2" />
      <Corner pos="right-6 top-5 rounded-tr-mg-sm border-r-2 border-t-2" />
      <Corner pos="bottom-5 left-6 rounded-bl-mg-sm border-b-2 border-l-2" />
      <Corner pos="bottom-5 right-6 rounded-br-mg-sm border-b-2 border-r-2" />
      <div className="relative w-[88px] space-y-2 overflow-hidden rounded-mg-xs bg-mg-raised px-3 py-3">
        <div className="h-1.5 w-3/4 rounded-mg-xs bg-mg-ink-2/60" />
        <div className="h-1.5 w-full rounded-mg-xs bg-mg-track" />
        <div className="h-1.5 w-full rounded-mg-xs bg-mg-track" />
        <div className="h-1.5 w-2/3 rounded-mg-xs bg-mg-track" />
        <div className="h-1.5 w-1/2 rounded-mg-xs bg-mg-ink-2/60" />
        <span className="mg-snap-scan absolute inset-x-0 top-0 h-0.5 bg-mg-gold" />
      </div>
    </div>
  );
}

function ConfirmVisual() {
  const rows = [
    ["Store", "Corner Market"],
    ["Date", "14 Mar"],
    ["Total", "$23.50"],
  ];
  return (
    <div className="flex h-[148px] flex-col justify-center gap-2 rounded-mg-sm bg-mg-bg px-4">
      {rows.map(([label, value], i) => (
        <div key={label} className="flex items-center justify-between gap-3 text-[13px] leading-[18px]">
          <span className="text-mg-muted">{label}</span>
          <span className="flex items-center gap-2 text-mg-ink">
            {value}
            <span
              className="mg-check grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold"
              style={{ "--i": i } as CSSProperties}
            >
              <CheckIcon size={10} />
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function FollowVisual() {
  const rows = [
    ["Groceries", 94, "bg-mg-cat-groceries"],
    ["Dining", 70, "bg-mg-cat-dining"],
    ["Transport", 81, "bg-mg-cat-transport"],
  ] as const;
  return (
    <div className="flex h-[148px] flex-col justify-center gap-3 rounded-mg-sm bg-mg-bg px-4">
      {rows.map(([name, pct, fill]) => (
        <div key={name}>
          <div className="flex justify-between text-[13px] leading-[18px]">
            <span className="text-mg-ink">{name}</span>
            <span className="text-mg-muted">{pct}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track">
            <div className={`mg-in-grow h-full rounded-mg-xs ${fill}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const STEPS: Array<{ title: string; body: string; visual: ReactNode }> = [
  {
    title: "Snap",
    body: "Take a photo of a receipt, or upload one you already have.",
    visual: <SnapVisual />,
  },
  {
    title: "Check",
    body: "Take a quick look at what it picked up and fix anything that's off.",
    visual: <ConfirmVisual />,
  },
  {
    title: "Follow",
    body: "Your budgets update as you go, so you always know where you stand.",
    visual: <FollowVisual />,
  },
];

export function HowItWorks() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-16 sm:px-8" aria-labelledby="how-title">
      <h2 id="how-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
        How it works
      </h2>
      <div className="relative mt-8">
        {/* A coin rolls along the line as the section scrolls into view, leaving a gold trail. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 hidden h-6 md:block" aria-hidden="true">
          <span className="absolute inset-x-0 top-1/2 h-px bg-mg-border-strong" />
          <span className="mg-trail absolute left-0 top-1/2 h-px w-[calc(100%-12px)] bg-mg-gold" />
          <span className="mg-roller">
            <MiniCoin />
          </span>
        </div>
        <ol className="grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative border-t border-mg-border-strong pt-6 md:border-t-0 md:pt-12">
              <p className="text-xs font-medium uppercase leading-4 tracking-[0.06em] text-mg-label">Step {i + 1}</p>
              <h3 className="mt-2 text-[28px] font-semibold leading-9 tracking-[-0.01em]">{s.title}</h3>
              <p className="mt-2 max-w-[300px] text-sm leading-5 text-mg-ink-2">{s.body}</p>
              <div className="mt-6" aria-hidden="true">
                {s.visual}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
