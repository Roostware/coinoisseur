"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";

export function Alert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className="mb-4 flex items-start gap-2 rounded-mg-sm border border-mg-border-strong bg-mg-bg px-3 py-2.5 text-[13px] leading-[18px] text-mg-ink"
    >
      <span
        className={`mt-[5px] size-2 shrink-0 rounded-full ${tone === "error" ? "bg-mg-danger" : "bg-mg-gold"}`}
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}

interface FieldProps extends Omit<ComponentProps<"input">, "id"> {
  label: string;
  hint?: string;
}

export function TextField({ label, hint, ...rest }: FieldProps) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium leading-[18px] text-mg-ink-2">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="mg-field" {...rest} />
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[12px] leading-4 text-mg-label">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordField({ label = "Password", hint, ...rest }: Omit<FieldProps, "type" | "label"> & { label?: string }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium leading-[18px] text-mg-ink-2">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="mg-field pr-16"
          {...rest}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          className="mg-focus absolute inset-y-0 right-1 my-1 rounded-mg-sm px-2.5 text-[12px] font-medium text-mg-muted hover:text-mg-ink"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[12px] leading-4 text-mg-label">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ busy, children, busyLabel }: { busy: boolean; children: ReactNode; busyLabel: string }) {
  return (
    <button type="submit" disabled={busy} className="mg-btn mg-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60">
      {busy ? busyLabel : children}
    </button>
  );
}

export function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="my-5 flex items-center gap-3 text-[12px] leading-4 text-mg-label" role="separator">
      <span className="h-px flex-1 bg-mg-border-strong" />
      {children}
      <span className="h-px flex-1 bg-mg-border-strong" />
    </div>
  );
}
