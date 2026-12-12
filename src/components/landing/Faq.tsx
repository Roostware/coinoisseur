import type { CSSProperties, ReactNode } from "react";
import { ChevronDownIcon } from "./Icons";

/**
 * Native disclosure elements: keyboard and screen reader friendly with no client JavaScript.
 * Every answer here describes what the app actually does today (checked against the backend),
 * including the limits, so keep them in step with the code.
 */
const QUESTIONS: Array<{ q: string; a: ReactNode }> = [
  {
    q: "How does it read my receipts?",
    a: (
      <>
        <p>
          When you upload a photo, an AI model (Anthropic’s Claude) reads it. It picks out the store, the date, the
          currency, each line item, the tax and the total, and suggests which of your categories the purchase belongs
          in.
        </p>
        <p>
          It happens in the background, so you can upload a receipt and carry on. The receipt switches to Ready when
          it’s done, and you can open it to check the result.
        </p>
      </>
    ),
  },
  {
    q: "How accurate is it?",
    a: (
      <>
        <p>
          Very good on clear, printed receipts, but not perfect. Faded thermal paper, crumpled slips and handwriting are
          harder, and it will sometimes get a line wrong or file something in the wrong category.
        </p>
        <p>
          That’s why everything is editable. You can change the store, date, any line item, the tax, the total and the
          category. If a scan fails outright, you can fill the receipt in by hand. And if you upload something that
          isn’t a receipt, it’ll tell you.
        </p>
      </>
    ),
  },
  {
    q: "What kind of photo works best?",
    a: (
      <>
        <p>
          Lay the receipt flat in decent light, on a darker surface if you can, and get the whole slip in the frame.
          Scan receipt opens your camera and takes the photo for you once the receipt is in view and steady, or you can
          tap the shutter yourself, or choose a photo you already have. JPEG, PNG and WebP photos all work.
        </p>
        <p>
          Big photos are shrunk in your browser before they upload, so you won’t run into file size limits. You upload
          one receipt at a time.
        </p>
      </>
    ),
  },
  {
    q: "Who can see my receipts, and can I delete them?",
    a: (
      <>
        <p>
          Only you. Everything you upload is tied to your account, receipt photos sit in private storage, and the only
          way to view one is a short-lived link created for you when you open it. There’s no sharing feature, and
          nothing is public.
        </p>
        <p>
          Delete a receipt and its photo goes with it. Photos are kept until you delete them.
        </p>
      </>
    ),
  },
  {
    q: "How do budgets work?",
    a: (
      <>
        <p>
          Set a monthly limit on any category, or leave it blank for no limit. Each category shows a bar that fills as
          you spend, so you can see at a glance how close you are.
        </p>
        <p>
          Spending counts toward the month printed on the receipt, not the day you uploaded it. Scanning last month’s
          receipts today puts them in last month, where they belong.
        </p>
      </>
    ),
  },
  {
    q: "Can I use my own categories?",
    a: (
      <p>
        Yes. You start with a set of everyday ones: Groceries, Dining, Transport, Shopping, Household, Health,
        Entertainment and Other. Add your own, or delete any you don’t use. If you delete one, its receipts aren’t
        lost. They just become uncategorized.
      </p>
    ),
  },
  {
    q: "Does it work with other currencies?",
    a: (
      <p>
        It reads the currency printed on each receipt and shows it correctly. But monthly totals and budgets add
        amounts together without converting between currencies, so it works best if you mostly spend in one currency.
        A receipt in euros and one in dollars will be added together as if they were the same.
      </p>
    ),
  },
  {
    q: "Does it connect to my bank?",
    a: (
      <p>
        No, and that’s on purpose. Coinoisseur only knows about the receipts you give it, so there are no bank logins,
        no linked accounts and nothing to revoke. The trade-off is that spending only shows up if you scan the receipt
        for it.
      </p>
    ),
  },
  {
    q: "Is there a limit on how many receipts I can scan?",
    a: (
      <p>
        Yes, 50 a day per account. That’s well beyond what most people need, and it keeps the cost of reading receipts
        from getting out of hand. The count resets each day.
      </p>
    ),
  },
];

export function Faq() {
  return (
    <section
      className="mg-defer mx-auto w-full max-w-[1120px] px-6 py-12 sm:px-8"
      style={{ "--h": "680px" } as CSSProperties}
      aria-labelledby="faq-title"
    >
      <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <div>
          <h2 id="faq-title" className="text-2xl font-semibold leading-8 tracking-[-0.01em]">
            Good to know
          </h2>
          <p className="mt-2 max-w-[320px] text-sm leading-5 text-mg-muted">
            The honest answers, including where it has limits.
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
              <div className="max-w-[580px] space-y-3 pb-6 text-sm leading-6 text-mg-ink-2">{item.a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
