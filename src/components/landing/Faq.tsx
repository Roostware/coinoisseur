import { ChevronDownIcon } from "./Icons";

/** Native disclosure elements: keyboard and screen reader friendly with no client JavaScript. */
const QUESTIONS = [
  {
    q: "What if it reads a receipt wrong?",
    a: "Open the receipt and correct the merchant, date, line items or total. If a scan fails completely, you can fill the receipt in by hand.",
  },
  {
    q: "Which receipts work best?",
    a: "Printed receipts photographed flat, in good light, with the whole slip in frame. Photos are shrunk in your browser before they upload, so large camera images are fine.",
  },
  {
    q: "How long does reading take?",
    a: "It happens in the background, so you can upload a receipt and carry on. It switches to Ready when it's done.",
  },
  {
    q: "Who can see my receipts?",
    a: "Only you. Each account's data is kept separate, receipt photos are stored privately, and signing out ends your session right away.",
  },
  {
    q: "Is there a limit on scans?",
    a: "Each account has a generous daily limit, set well above normal use, which keeps costs in check for everyone.",
  },
];

export function Faq() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8" aria-labelledby="faq-title">
      <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <div>
          <h2 id="faq-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
            Questions, answered
          </h2>
          <p className="mt-2 max-w-[320px] text-sm leading-5 text-mg-muted">
            The short version of what people ask before their first receipt.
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
