import type { PanelTab } from "@/lib/store/trip-store";

/**
 * Pacchetto B: le 11 vecchie sezioni vivono in 4 voci.
 * Nessuna funzione persa: ogni pannello ha una casa precisa.
 */
export type MainSection = "viaggio" | "naviga" | "salvati" | "altro";

export const MAIN_SECTIONS: Array<{ id: MainSection; label: string }> = [
  { id: "viaggio", label: "Viaggio" },
  { id: "naviga", label: "Naviga" },
  { id: "salvati", label: "Salvati" },
  { id: "altro", label: "Altro" },
];

export const PANEL_SECTION: Record<PanelTab, MainSection> = {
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

/** Pannello che si apre toccando una voce principale. */
export const SECTION_HOME_PANEL: Record<MainSection, PanelTab> = {
  viaggio: "itinerary",
  naviga: "navigate",
  salvati: "saved",
  altro: "preferences",
};

export function sectionForPanel(panel: PanelTab): MainSection {
  return PANEL_SECTION[panel];
}
