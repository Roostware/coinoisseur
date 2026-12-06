import { Suspense } from "react";
import { SignIn } from "./SignIn";

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-4 dark:bg-black">
      <main className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-950 dark:ring-zinc-800">
        <h1 className="text-2xl font-semibold tracking-tight">Coinoisseur</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Snap your receipts, and we&apos;ll turn them into a budget you can actually follow.
        </p>
        <Suspense fallback={<div className="mt-8 h-56" />}>
          <SignIn />
        </Suspense>
      </main>
    </div>
  );
}
