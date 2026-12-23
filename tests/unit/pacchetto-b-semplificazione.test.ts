/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from "vitest";
import {
  parseThemePreference,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
} from "@/lib/theme";
import {
  MAIN_SECTIONS,
  PANEL_SECTION,
  SECTION_HOME_PANEL,
  sectionForPanel,
} from "@/lib/navigation-sections";
import {
  listSavedPlaces,
  removeSavedPlace,
  restoreSavedPlace,
  saveSavedPlace,
} from "@/lib/storage/saved-places";
import type { PanelTab } from "@/lib/store/trip-store";

describe("tema Chiaro / Scuro / Automatico", () => {
  beforeEach(() => localStorage.clear());

  it("senza scelta salvata il default è Automatico", () => {
    expect(readThemePreference()).toBe("auto");
    expect(parseThemePreference(null)).toBe("auto");
    expect(parseThemePreference("valore-vecchio")).toBe("auto");
  });

  it("chi aveva già scelto Chiaro o Scuro conserva la scelta", () => {
    localStorage.setItem("itinera.theme.v1", "dark");
    expect(readThemePreference()).toBe("dark");
    localStorage.setItem("itinera.theme.v1", "light");
    expect(readThemePreference()).toBe("light");
  });

  it("si può tornare ad Automatico e resta salvato", () => {
    writeThemePreference("dark");
    expect(readThemePreference()).toBe("dark");
    writeThemePreference("auto");
    expect(readThemePreference()).toBe("auto");
    expect(localStorage.getItem("itinera.theme.v1")).toBe("auto");
  });

  it("Automatico segue il telefono, Chiaro/Scuro restano fissi", () => {
    expect(resolveTheme("auto", true)).toBe("dark");
    expect(resolveTheme("auto", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("navigazione a 4 voci, nessuna sezione persa", () => {
  it("le voci sono Viaggio, Naviga, Salvati, Altro in quest’ordine", () => {
    expect(MAIN_SECTIONS.map((s) => s.label)).toEqual([
      "Viaggio",
      "Naviga",
      "Salvati",
      "Altro",
    ]);
  });

  it("ogni vecchia sezione ha una casa nelle 4 voci", () => {
    const expected: Record<PanelTab, string> = {
      itinerary: "viaggio",
      giro: "viaggio",
      summary: "viaggio",
      parking: "viaggio",
      fuel: "viaggio",
      navigate: "naviga",
      saved: "salvati",
      preferences: "altro",
      exclusions: "altro",
      assistant: "altro",
      setup: "altro",
    };
    for (const [panel, section] of Object.entries(expected)) {
      expect(sectionForPanel(panel as PanelTab)).toBe(section);
      expect(PANEL_SECTION[panel as PanelTab]).toBe(section);
    }
    expect(Object.keys(PANEL_SECTION)).toHaveLength(11);
  });

  it("ogni voce apre un pannello della sua sezione", () => {
    for (const section of MAIN_SECTIONS) {
      expect(sectionForPanel(SECTION_HOME_PANEL[section.id])).toBe(section.id);
    }
  });
});

describe("annulla eliminazione posto preferito", () => {
  beforeEach(() => localStorage.clear());

  const place = {
    id: "como-test",
    label: "Como",
    location: { lat: 45.81, lng: 9.08 },
    source: "manual" as const,
  };

  it("elimina e ripristina lo stesso posto con le stesse date", () => {
    const saved = saveSavedPlace({ kind: "favorite", label: "Lago", place });
    removeSavedPlace(saved.id);
    expect(listSavedPlaces()).toHaveLength(0);
    restoreSavedPlace(saved);
    const restored = listSavedPlaces();
    expect(restored).toHaveLength(1);
    expect(restored[0]).toEqual(saved);
  });

  it("ripristinare due volte non duplica il posto", () => {
    const saved = saveSavedPlace({ kind: "home", label: "Casa", place });
    removeSavedPlace(saved.id);
    restoreSavedPlace(saved);
    restoreSavedPlace(saved);
    expect(listSavedPlaces()).toHaveLength(1);
  });
});
