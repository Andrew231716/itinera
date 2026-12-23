export type ThemePreference = "light" | "dark" | "auto";
export type ResolvedTheme = "light" | "dark";
/** @deprecated Usa ThemePreference / ResolvedTheme. */
export type ThemeMode = ResolvedTheme;

const STORAGE_KEY = "itinera.theme.v1";
export const THEME_CHANGE_EVENT = "itinera-theme-change";

export function parseThemePreference(
  value: string | null | undefined,
): ThemePreference {
  if (value === "light" || value === "dark" || value === "auto") return value;
  // Nessuna scelta salvata (o valore vecchio non riconosciuto): Automatico.
  return "auto";
}

export function resolveTheme(
  preference: ThemePreference,
  prefersDark: boolean,
): ResolvedTheme {
  if (preference === "auto") return prefersDark ? "dark" : "light";
  return preference;
}

export function systemPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

export function readThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "auto";
  try {
    return parseThemePreference(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "auto";
  }
}

export function writeThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // ignore
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ThemePreference>(THEME_CHANGE_EVENT, {
        detail: preference,
      }),
    );
  }
}

export function applyThemeToDocument(mode: ResolvedTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}

export function applyThemePreference(
  preference: ThemePreference,
): ResolvedTheme {
  const resolved = resolveTheme(preference, systemPrefersDark());
  applyThemeToDocument(resolved);
  return resolved;
}

/** @deprecated Usa readThemePreference + resolveTheme. */
export function readStoredTheme(): ResolvedTheme {
  return resolveTheme(readThemePreference(), systemPrefersDark());
}

/** @deprecated Usa writeThemePreference. */
export function writeStoredTheme(mode: ResolvedTheme): void {
  writeThemePreference(mode);
}
