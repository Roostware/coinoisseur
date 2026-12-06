import type { ReactNode } from "react";
import { CheckIcon, GaugeIcon, ScanIcon, TagIcon, CalendarIcon, ArrowRightIcon } from "./Icons";
import { HEAT_CLASSES, heatLevels } from "./heat";

/**
 * Bento feature grid. Each card pairs a short pitch with a small piece of the real
 * product UI, drawn from the same marks as the dashboard (6px meters, 12px heatmap
 * squares). Everything is static sample data, hidden from screen readers; the card
 * text carries the meaning.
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
  { merchant: "Corner Market", category: "Groceries", dot: "bg-mg-gold" },
  { merchant: "Noodle Bar", category: "Dining", dot: "bg-mg-heat-3" },
  { merchant: "City Transit", category: "Transport", dot: "bg-mg-heat-2" },
];

const HEAT = heatLevels(14, 2);

export function Features() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="features-title">
      <h2 id="features-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
        Less typing, more clarity
      </h2>
      <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
        Everything between the till and your budget happens for you.
      </p>

      <ul className="mt-8 grid gap-6 lg:grid-cols-6">
        <FeatureCard
          className="lg:col-span-4"
          icon={<ScanIcon size={18} />}
          title="Reads every receipt"
          body="Upload a photo and Coinoisseur pulls out the merchant, date, line items and total. Correct anything it misses."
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
                <span className="ml-0.5 h-4 w-px bg-mg-gold" />
              </span>
              <span className="flex h-11 w-24 items-center justify-end rounded-mg-sm border border-mg-control px-3 text-[13px] tabular-nums leading-[18px] text-mg-ink">
                $14.70
              </span>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs leading-[18px] text-mg-muted">
              <span className="grid size-3.5 place-items-center rounded-full bg-mg-gold text-mg-on-gold">
                <CheckIcon size={10} />
              </span>
              Corrected from x2, total now $28.40
            </p>
          </div>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-2"
          icon={<TagIcon size={18} />}
          title="Files it for you"
          body="Each receipt lands in a category, so groceries, dining and the rest add up on their own."
        >
          <ul className="space-y-2.5">
            {FILED.map((f) => (
              <li key={f.merchant} className="flex items-center justify-between gap-2 text-[13px] leading-[18px]">
                <span className="truncate text-mg-ink-2">{f.merchant}</span>
                <span className="flex shrink-0 items-center gap-2 text-mg-muted">
                  <ArrowRightIcon size={14} />
                  <span className="flex items-center gap-2 rounded-mg-sm border border-mg-control px-2.5 py-1 text-xs leading-4 text-mg-ink-2">
                    <span className={`size-2 rounded-full ${f.dot}`} />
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
          title="Keeps you on budget"
          body="Set a monthly limit per category and watch the meter fill as the month goes on. You'll see it the moment one runs over."
        >
          <ul className="space-y-4">
            <li>
              <div className="flex items-baseline justify-between text-[13px] leading-[18px]">
                <span className="text-mg-ink">Transport</span>
                <span className="text-mg-muted">$244 of $300</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-mg-xs bg-mg-track">
                <div className="h-full rounded-mg-xs bg-mg-gold" style={{ width: "81%" }} />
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
                <div className="h-full w-full rounded-mg-xs bg-mg-gold" />
              </div>
            </li>
          </ul>
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-3"
          icon={<CalendarIcon size={18} />}
          title="Shows the whole month"
          body="A spending heatmap and a category split make busy days, big weeks and habits easy to spot."
        >
          <div className="flex items-end justify-between gap-4">
            <div
              className="grid grid-flow-col gap-1"
              style={{ gridTemplateRows: "repeat(7, 12px)", gridAutoColumns: "12px" }}
            >
              {HEAT.map((level, i) => (
                <span key={i} className={`rounded-mg-xs ${HEAT_CLASSES[level]}`} />
              ))}
            </div>
            <div className="hidden items-center gap-1.5 text-xs leading-4 text-mg-muted sm:flex">
              Less
              {HEAT_CLASSES.map((c) => (
                <span key={c} className={`size-3 rounded-mg-xs ${c}`} />
              ))}
              More
            </div>
          </div>
        </FeatureCard>
      </ul>
    </section>
  );
}
