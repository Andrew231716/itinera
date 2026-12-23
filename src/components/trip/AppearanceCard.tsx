"use client";

import { useTheme } from "@/hooks/useTheme";
import type { ThemePreference } from "@/lib/theme";
import { cn } from "@/components/ui/primitives";

const OPTIONS: Array<{ id: ThemePreference; label: string }> = [
  { id: "light", label: "Chiaro" },
  { id: "dark", label: "Scuro" },
  { id: "auto", label: "Automatico" },
];

export function AppearanceCard() {
  const { preference, theme, setPreference } = useTheme();
  const note =
    preference === "auto"
      ? `Adesso segue il telefono: in questo momento è ${
          theme === "dark" ? "scuro" : "chiaro"
        }.`
      : preference === "dark"
        ? "Adesso: scuro, sempre."
        : "Adesso: chiaro, sempre.";

  return (
    <section className="workspace-card" aria-label="Aspetto">
      <h3 className="text-[19px] font-semibold text-[var(--ink)]">Aspetto</h3>
      <p className="mt-1 text-sm text-[var(--ink-muted)]">
        Automatico segue il telefono: chiaro di giorno, scuro di sera.
      </p>
      <div
        className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-[var(--surface-3)] p-1"
        role="group"
        aria-label="Scelta aspetto"
      >
        {OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={preference === option.id}
            onClick={() => setPreference(option.id)}
            className={cn(
              "min-h-[46px] rounded-xl text-[15px] font-semibold transition",
              preference === option.id
                ? "bg-[var(--surface)] text-[var(--ink)] shadow"
                : "text-[var(--ink-muted)]",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 text-sm text-[var(--ink-muted)]">
        {note}
      </p>
    </section>
  );
}
