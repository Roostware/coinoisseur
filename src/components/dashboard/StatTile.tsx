import type { ReactNode } from "react";

/** A secondary stat: a quiet label, the value in the `stat` style and one line of context. */
export function StatTile({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  note: ReactNode;
}) {
  return (
    <div className="mg-card flex flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] leading-[18px] text-mg-muted">{label}</p>
        <span className="grid size-8 shrink-0 place-items-center rounded-mg-sm border border-mg-gold/25 bg-mg-wash text-mg-gold">
          {icon}
        </span>
      </div>
      <p className="mt-3 truncate text-[28px] font-semibold leading-9 tracking-[-0.02em] text-mg-ink sm:text-[36px] sm:leading-[44px]">
        {value}
      </p>
      <p className="mt-1 truncate text-[13px] leading-[18px] text-mg-muted">{note}</p>
    </div>
  );
}
