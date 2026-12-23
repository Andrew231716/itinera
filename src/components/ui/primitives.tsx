import { clsx } from "clsx";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

export function Button({
  type = "button",
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-45",
        size === "sm" && "min-h-11 px-3 text-sm",
        size === "md" && "min-h-12 px-4 text-[15px]",
        size === "lg" && "min-h-[58px] rounded-2xl px-5 text-lg font-semibold",
        variant === "primary" &&
          "bg-[var(--brand)] text-[var(--brand-ink)] shadow-sm hover:brightness-110 active:scale-[0.98]",
        variant === "secondary" &&
          "bg-[var(--surface-2)] text-[var(--ink)] hover:bg-[var(--surface-3)]",
        variant === "ghost" &&
          "bg-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]",
        variant === "outline" &&
          "border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--brand)]",
        variant === "danger" &&
          "bg-[var(--danger-soft)] text-[var(--danger)] hover:brightness-105",
        className,
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "box-border min-h-12 w-full min-w-0 max-w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-faint)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]",
        className,
      )}
      {...props}
    />
  );
}

export function TextArea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--ink-faint)] focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]",
        className,
      )}
      {...props}
    />
  );
}

export function Label({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]",
        className,
      )}
    >
      {children}
    </label>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[19px] font-semibold tracking-tight text-[var(--ink)]">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-sm text-[var(--ink-muted)]">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  soft,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  soft?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl px-1 py-2.5 transition hover:bg-[var(--surface-2)]">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
          {label}
          {soft ? (
            <span className="rounded-md bg-[var(--surface-3)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              preferenza
            </span>
          ) : null}
        </div>
        {description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-8 w-[52px] shrink-0 rounded-full transition-colors",
          checked ? "bg-[var(--brand)]" : "bg-[var(--surface-3)]",
        )}
      >
        <span
          className={cn(
            "absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-5",
          )}
        />
      </button>
    </label>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "brand" | "warn" | "demo" | "ok";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[.78rem] font-semibold",
        tone === "neutral" && "bg-[var(--surface-3)] text-[var(--ink-muted)]",
        tone === "brand" && "bg-[var(--brand-soft)] text-[var(--brand-soft-ink)]",
        tone === "warn" && "bg-amber-100 text-amber-800",
        tone === "demo" && "bg-sky-100 text-sky-800",
        tone === "ok" && "bg-emerald-100 text-emerald-800",
      )}
    >
      {children}
    </span>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface-2)] px-3 py-4 text-center text-sm leading-relaxed text-[var(--ink-muted)]">
      {children}
    </p>
  );
}
