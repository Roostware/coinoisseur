import { ChevronDownIcon } from "./Icons";

/** Native disclosure elements: keyboard and screen reader friendly with no client JavaScript. */
const QUESTIONS = [
  {
    q: "What if it gets a receipt wrong?",
    a: "Open it and fix the store, date, items or total. If a scan fails outright, you can type the whole thing in yourself.",
  },
  {
    q: "What should I photograph?",
    a: "Printed receipts, laid flat, in decent light, with the whole slip in the frame. Big phone photos are fine. We shrink them before they upload.",
  },
  {
    q: "How long does it take?",
    a: "Not long, and you don't have to sit there. Upload it and move on. It flips to Ready when it's done.",
  },
  {
    q: "Who can see my receipts?",
    a: "Only you. Your data is kept separate from everyone else's, the photos are private, and signing out ends your session immediately.",
  },
  {
    q: "Is there a limit on scans?",
    a: "Yes, a daily one, set well above what most people need. It stops our costs from running away.",
  },
];

export function Faq() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="faq-title">
      <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <div>
          <h2 id="faq-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
            Common questions
          </h2>
          <p className="mt-2 max-w-[320px] text-sm leading-5 text-mg-muted">
            Short answers, no fine print.
          </p>
        </div>
        <div className="mg-faq divide-y divide-mg-border rounded-mg-md border border-mg-border bg-mg-surface shadow-mg-card">
          {QUESTIONS.map((item) => (
            <details key={item.q} className="group px-6">
              <summary className="mg-focus flex min-h-[64px] cursor-pointer items-center justify-between gap-4 rounded-mg-sm text-sm font-medium leading-5 text-mg-ink">
                {item.q}
                <span className="shrink-0 text-mg-muted transition-transform duration-200 group-open:rotate-180">
                  <ChevronDownIcon size={18} />
                </span>
              </summary>
              <p className="max-w-[560px] pb-5 text-sm leading-5 text-mg-ink-2">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
