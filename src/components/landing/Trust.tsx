import type { ReactNode } from "react";
import { CloudIcon, KeyIcon, ShieldIcon } from "./Icons";

/** Plain-language privacy points. Each one describes something the backend actually does. */
const POINTS: Array<{ icon: ReactNode; title: string; body: string }> = [
  {
    icon: <ShieldIcon size={18} />,
    title: "Only you can see them",
    body: "Everything you upload is tied to your account, and the photos are stored privately.",
  },
  {
    icon: <KeyIcon size={18} />,
    title: "Sign-in that stays put",
    body: "Your session lives in a protected cookie that page scripts can't read, and signing out ends it right away.",
  },
  {
    icon: <CloudIcon size={18} />,
    title: "Encrypted on the way",
    body: "Everything is sent over HTTPS and runs on managed AWS services.",
  },
];

export function Trust() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="trust-title">
      <div className="rounded-mg-md border border-mg-border bg-mg-surface p-8 shadow-mg-card md:p-10">
        <h2 id="trust-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
          Your receipts are your business
        </h2>
        <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
          They show where you shop and what you buy, so we keep them locked down.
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
