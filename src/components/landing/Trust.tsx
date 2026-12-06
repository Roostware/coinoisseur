import type { ReactNode } from "react";
import { CloudIcon, KeyIcon, ShieldIcon } from "./Icons";

/** Plain-language privacy points. Each one describes something the backend actually does. */
const POINTS: Array<{ icon: ReactNode; title: string; body: string }> = [
  {
    icon: <ShieldIcon size={18} />,
    title: "Only you can see your data",
    body: "Every request is scoped to your account, and receipt photos are stored privately.",
  },
  {
    icon: <KeyIcon size={18} />,
    title: "Sessions scripts can't read",
    body: "Sign-in uses protected cookies that page scripts can't touch, and signing out ends the session at once.",
  },
  {
    icon: <CloudIcon size={18} />,
    title: "Encrypted and serverless",
    body: "Everything travels over HTTPS and runs on managed AWS services, with no servers of ours to leave open.",
  },
];

export function Trust() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="trust-title">
      <div className="rounded-mg-md border border-mg-border bg-mg-surface p-8 shadow-mg-card md:p-10">
        <h2 id="trust-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
          Your receipts stay yours
        </h2>
        <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
          Receipts show where you shop and what you buy, so we treat them that way.
        </p>
        <ul className="mt-8 grid gap-8 md:grid-cols-3">
          {POINTS.map((p) => (
            <li key={p.title} className="flex gap-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-mg-sm border border-mg-gold/25 bg-mg-wash text-mg-gold">
                {p.icon}
              </span>
              <div>
                <h3 className="text-base font-semibold leading-6">{p.title}</h3>
                <p className="mt-1 text-sm leading-5 text-mg-ink-2">{p.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
