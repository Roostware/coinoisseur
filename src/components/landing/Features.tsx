import type { CSSProperties, ReactNode } from "react";
import { ArrowRightIcon, CalendarIcon, CheckIcon, GaugeIcon, ScanIcon, TagIcon } from "./Icons";
import { HEAT_CLASSES, heatLevels } from "./heat";

/**
 * Bento feature grid. Each card pairs a couple of plain sentences with a small piece of
 * the real product UI, drawn from the same marks as the dashboard (6px meters, 12px
 * heatmap squares) and colored by category. Everything is static sample data, hidden
 * from screen readers; the card text carries the meaning.
 */

function FeatureCard({
  icon,
  title,
  body,
  className,
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <li className={`flex flex-col rounded-mg-md border border-mg-border bg-mg-surface p-6 shadow-mg-card ${className}`}>
      <span className="grid size-9 place-items-center rounded-mg-sm border border-mg-gold/25 bg-mg-wash text-mg-gold">
        {icon}
      </span>
      <h3 className="mt-5 text-base font-semibold leading-6">{title}</h3>
      <p className="mt-2 max-w-[440px] text-sm leading-5 text-mg-ink-2">{body}</p>
      <div className="mt-6 flex-1 content-end" aria-hidden="true">
        {children}
      </div>
    </li>
  );
}

const FILED = [
  { merchant: "Corner Market", category: "Groceries", dot: "bg-mg-cat-groceries" },
  { merchant: "Noodle Bar", category: "Dining", dot: "bg-mg-cat-dining" },
  { merchant: "City Transit", category: "Transport", dot: "bg-mg-cat-transport" },
  { merchant: "Pharmacy", category: "Health", dot: "bg-mg-cat-health" },
];

const HEAT = heatLevels(14, 2);

export function Features() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="features-title">
      <h2 id="features-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
        What it actually does
      </h2>
      <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
        No bank logins and no spreadsheet. Just the receipts you already have.
      </p>

      <ul className="mt-8 grid gap-6 lg:grid-cols-6">
        <FeatureCard
          className="lg:col-span-4"
          icon={<ScanIcon size={18} />}
          title="It reads the receipt"
          body="Upload a photo and it picks out the store, the date, each line item and the total. If it gets something wrong, edit it right there."
        >
          <div className="rounded-mg-sm bg-mg-bg p-4">
            <div className="flex items-center justify-between text-[13px] leading-[18px] text-mg-ink-2">
              <span>Sourdough loaf</span>
              <span className="tabular-nums text-mg-muted">$6.50</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[13px] leading-[18px] text-mg-ink-2">
              <span>Free-range eggs</span>
              <span className="tabular-nums text-mg-muted">$7.20</span>
            </div>
            {/* A line the reader got wrong, mid-correction */}
            <div className="mt-3 flex items-center gap-3">
              <span className="flex h-11 flex-1 items-center rounded-mg-sm border border-mg-ring bg-mg-wash px-3 text-[13px] leading-[18px] text-mg-ink">
                Oat milk x3
                <span className="mg-caret ml-0.5 h-4 w-px bg-mg-gold" />
              </span>
              <span className="flex h-11 w-24 items-center justify-end rounded-mg-sm border border-mg-control px-3 text-[13px] tabular-nums leading-[18px] text-mg-ink">
                $14.70
              </span>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs leading-[18px] text-mg-muted">
              <span className="grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
                <CheckIcon size={10} />
              </span>
              Fixed: it said x2. The total is now $28.40.
            </p>
          </div>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-2"
          icon={<TagIcon size={18} />}
          title="It sorts it for you"
          body="Every receipt goes into a category, so the grocery runs and the takeout nights add up without you doing anything."
        >
          <ul className="space-y-2.5">
            {FILED.map((f, i) => (
              <li
                key={f.merchant}
                className="mg-in-pop flex items-center justify-between gap-2 text-[13px] leading-[18px]"
                style={{ "--i": i } as CSSProperties}
              >
                <span className="truncate text-mg-ink-2">{f.merchant}</span>
                <span className="flex shrink-0 items-center gap-2 text-mg-muted">
                  <ArrowRightIcon size={14} />
                  <span className="flex w-[104px] items-center gap-2 rounded-mg-sm border border-mg-control px-2.5 py-1 text-xs leading-4 text-mg-ink-2">
                    <span className={`size-2 shrink-0 rounded-full ${f.dot}`} />
                    {f.category}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-3"
          icon={<GaugeIcon size={18} />}
          title="It tells you when you're close"
          body="Give a category a monthly limit and the bar fills as you spend. Go over and you'll see it."
        >
          <ul className="space-y-4">
            <li>
              <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                <span className="text-mg-ink">Transport</span>
                <span className="text-mg-muted">$244 of $300</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track">
                <div className="mg-in-grow h-full rounded-mg-xs bg-mg-cat-transport" style={{ width: "81%" }} />
              </div>
            </li>
            <li>
              <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                <span className="flex items-center gap-2 text-mg-ink">
                  Dining
                  <span className="flex items-center gap-1.5 text-xs leading-4 text-mg-ink-2">
                    <span className="size-2 rounded-full bg-mg-danger" />
                    Over by $42
                  </span>
                </span>
                <span className="text-mg-muted">$642 of $600</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track">
                <div className="mg-in-grow h-full w-full rounded-mg-xs bg-mg-cat-dining" />
              </div>
            </li>
            <li>
              <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                <span className="text-mg-ink">Groceries</span>
                <span className="text-mg-muted">$660 of $700</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track">
                <div className="mg-in-grow h-full rounded-mg-xs bg-mg-cat-groceries" style={{ width: "94%" }} />
              </div>
            </li>
          </ul>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-3"
          icon={<CalendarIcon size={18} />}
          title="It shows you the month"
          body="A calendar of your spending days and a split by category. Handy for spotting the week you ordered out five times."
        >
          <div className="flex items-end justify-between gap-4">
            <div
              className="grid grid-flow-col gap-1"
              style={{ gridTemplateRows: "repeat(7, 12px)", gridAutoColumns: "12px" }}
            >
              {HEAT.map((level, i) => (
                <span
                  key={i}
                  className={`mg-in-cell rounded-mg-xs ${HEAT_CLASSES[level]}`}
                  style={{ "--c": Math.floor(i / 7) } as CSSProperties}
                />
              ))}
            </div>
            <div className="hidden items-center gap-1.5 text-xs leading-4 text-mg-muted sm:flex">
              Quiet
              {HEAT_CLASSES.map((c) => (
                <span key={c} className={`size-3 rounded-mg-xs ${c}`} />
              ))}
              Busy
            </div>
          </div>
        </FeatureCard>
      </ul>
    </section>
  );
}
