import type { CSSProperties, ReactNode } from "react";
import { CloudIcon, KeyIcon, ShieldIcon } from "./Icons";

/** Plain-language privacy points. Each one describes something the backend actually does. */
const POINTS: Array<{ icon: ReactNode; title: string; body: string }> = [
  {
    icon: <ShieldIcon size={18} />,
    title: "Only you can see them",
    body: "Your receipts and photos belong to your account and nobody else's, and you can delete any of them whenever you like.",
  },
  {
    icon: <KeyIcon size={18} />,
    title: "Locked-down sign-in",
    body: "You stay signed in with a protected cookie that scripts on the page can't read, and signing out ends the session straight away.",
  },
  {
    icon: <CloudIcon size={18} />,
    title: "Stored on AWS",
    body: "Everything travels over HTTPS and is stored in our own AWS account. To read a photo we send it to Anthropic's API, which doesn't use it to train its models.",
  },
];

export function Trust() {
  return (
    <section
      className="mg-defer mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8"
      style={{ "--h": "400px" } as CSSProperties}
      aria-labelledby="trust-title"
    >
      <div className="rounded-mg-md border border-mg-border bg-mg-surface p-8 shadow-mg-card md:p-10">
        <h2 id="trust-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
          Your receipts are private
        </h2>
        <p className="mt-2 max-w-[520px] text-sm leading-5 text-mg-muted">
          They show where you shop and what you buy, and we treat them that way.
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
