import type { PlaceSuggestion } from "@/lib/types/route";
import type { PlaceRef } from "@/lib/types/trip";
import type { SavedPlace } from "@/lib/storage/saved-places";
import { savedPlaceKindLabel } from "@/lib/storage/saved-places";
import type { TripHistoryEntry } from "@/lib/storage/trip-history";

/**
 * Risparmio quota nella ricerca luoghi (pacchetto C).
 *
 * Regole:
 * - Google viene chiamato solo da 3 caratteri in su, dopo 450 ms di pausa.
 * - Posti salvati e luoghi usati di recente (già sul telefono) si mostrano
 *   subito, anche con 2 caratteri, senza chiamare Google e senza la
 *   chiamata "dettagli" alla scelta (le coordinate sono già note).
 * - La stessa ricerca ripetuta entro 60 secondi riusa la risposta tenuta
 *   SOLO in memoria della sessione: niente viene scritto su disco o in
 *   localStorage, in linea con i termini Google Maps Platform che non
 *   consentono di archiviare i contenuti Places. Scaduti i 60 secondi,
 *   la ricerca torna live.
 * - Richieste identiche già in corso (es. partenza e arrivo) condividono
 *   una sola chiamata.
 */

export const PLACE_SEARCH_MIN_CHARS = 3;
export const PLACE_SEARCH_DEBOUNCE_MS = 450;
export const PLACE_SEARCH_CACHE_TTL_MS = 60_000;
const LOCAL_MIN_CHARS = 2;
const MAX_LOCAL_SUGGESTIONS = 4;

export function normalizePlaceQuery(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function shouldQueryGoogle(value: string): boolean {
  return normalizePlaceQuery(value).length >= PLACE_SEARCH_MIN_CHARS;
}

export interface KnownPlace {
  place: PlaceRef;
  /** Testo secondario già pronto, es. «Casa · Posto salvato». */
  hint: string;
}

/** Posti salvati + luoghi della cronologia, senza doppioni (prima i salvati). */
export function collectKnownPlaces(
  saved: SavedPlace[],
  history: TripHistoryEntry[],
): KnownPlace[] {
  const seen = new Set<string>();
  const out: KnownPlace[] = [];
  const push = (place: PlaceRef | null | undefined, hint: string) => {
    if (!place?.location) return;
    const key =
      place.placeId ??
      `${place.location.lat.toFixed(5)},${place.location.lng.toFixed(5)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ place, hint });
  };
  for (const item of saved) {
    push(item.place, `${savedPlaceKindLabel(item.kind)} · Posto salvato`);
  }
  for (const entry of history) {
    push(entry.trip.origin, "Usato di recente");
    for (const stop of entry.trip.stops) push(stop.place, "Usato di recente");
    push(entry.trip.destination, "Usato di recente");
  }
  return out;
}

/** Suggerimenti dai dati già sul telefono: zero chiamate Google. */
export function localPlaceSuggestions(
  value: string,
  known: KnownPlace[],
): PlaceSuggestion[] {
  const query = normalizePlaceQuery(value);
  if (query.length < LOCAL_MIN_CHARS) return [];
  const matches: PlaceSuggestion[] = [];
  for (const { place, hint } of known) {
    const haystack = normalizePlaceQuery(
      `${place.label} ${place.address ?? ""}`,
    );
    if (!haystack.includes(query)) continue;
    matches.push({
      placeId: place.placeId ?? place.id,
      primaryText: place.label,
      secondaryText: place.address ? `${hint} · ${place.address}` : hint,
      fullText: place.address ?? place.label,
      location: place.location,
      source: "saved",
    });
    if (matches.length >= MAX_LOCAL_SUGGESTIONS) break;
  }
  return matches;
}

/** Locali prima, poi Google, senza doppioni per placeId. */
export function mergePlaceSuggestions(
  local: PlaceSuggestion[],
  remote: PlaceSuggestion[],
): PlaceSuggestion[] {
  const seen = new Set(local.map((s) => s.placeId));
  return [...local, ...remote.filter((s) => !seen.has(s.placeId))];
}

interface CacheEntry<T> {
  at: number;
  value: T;
}

/** Cache solo in memoria, brevissima: mai persistente (termini Google). */
export class SessionSuggestionCache<T> {
  private entries = new Map<string, CacheEntry<T>>();

  constructor(
    private ttlMs: number = PLACE_SEARCH_CACHE_TTL_MS,
    private now: () => number = () => Date.now(),
  ) {}

  get(query: string): T | null {
    const key = normalizePlaceQuery(query);
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (this.now() - entry.at > this.ttlMs) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  set(query: string, value: T): void {
    this.entries.set(normalizePlaceQuery(query), {
      at: this.now(),
      value,
    });
  }
}

/** Una sola chiamata per richieste identiche già in corso. */
export function dedupeInFlight<T>(
  inFlight: Map<string, Promise<T>>,
  query: string,
  factory: () => Promise<T>,
): Promise<T> {
  const key = normalizePlaceQuery(query);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = factory().finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}
