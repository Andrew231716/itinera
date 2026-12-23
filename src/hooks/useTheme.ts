"use client";

import { useCallback, useEffect, useState } from "react";
import {
  applyThemePreference,
  parseThemePreference,
  readThemePreference,
  resolveTheme,
  systemPrefersDark,
  THEME_CHANGE_EVENT,
  writeThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>("auto");
  const [theme, setThemeState] = useState<ResolvedTheme>("light");

  const apply = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    setThemeState(applyThemePreference(next));
  }, []);

  useEffect(() => {
    apply(readThemePreference());

    const onThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<ThemePreference>).detail;
      apply(parseThemePreference(detail));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "itinera.theme.v1") {
        apply(parseThemePreference(event.newValue));
      }
    };
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onMedia = () => {
      // Solo Automatico segue il telefono; Chiaro/Scuro restano fissi.
      if (readThemePreference() === "auto") {
        setThemeState(resolveTheme("auto", systemPrefersDark()));
        applyThemePreference("auto");
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
    window.addEventListener("storage", onStorage);
    media?.addEventListener?.("change", onMedia);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
      window.removeEventListener("storage", onStorage);
      media?.removeEventListener?.("change", onMedia);
    };
  }, [apply]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      writeThemePreference(next);
      apply(next);
    },
    [apply],
  );

  /** Compatibilità: imposta un tema fisso Chiaro/Scuro. */
  const setTheme = useCallback(
    (mode: ResolvedTheme) => setPreference(mode),
    [setPreference],
  );

  const toggleTheme = useCallback(() => {
    setPreference(theme === "dark" ? "light" : "dark");
  }, [setPreference, theme]);

  return { theme, preference, setPreference, setTheme, toggleTheme };
}
