import { describe, expect, it, vi } from "vitest";
import {
  PLACE_SEARCH_CACHE_TTL_MS,
  PLACE_SEARCH_DEBOUNCE_MS,
  PLACE_SEARCH_MIN_CHARS,
  SessionSuggestionCache,
  collectKnownPlaces,
  dedupeInFlight,
  localPlaceSuggestions,
  mergePlaceSuggestions,
  normalizePlaceQuery,
  shouldQueryGoogle,
} from "@/lib/places/search-economy";
import type { SavedPlace } from "@/lib/storage/saved-places";
import type { TripHistoryEntry } from "@/lib/storage/trip-history";
import type { PlaceRef } from "@/lib/types/trip";

const casa: PlaceRef = {
  id: "casa",
  label: "Casa",
  address: "Via Roma 1, Rozzano",
  placeId: "pid-casa",
  location: { lat: 45.38, lng: 9.16 },
  source: "places",
};
const como: PlaceRef = {
  id: "como",
  label: "Como",
  address: "Como CO",
  placeId: "pid-como",
  location: { lat: 45.8, lng: 9.08 },
  source: "places",
};

const saved: SavedPlace[] = [
  {
    id: "s1",
    kind: "home",
    label: "Casa",
    place: casa,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const history = [
  {
    id: "h1",
    computedAt: "2026-12-20T00:00:00.000Z",
    fingerprint: "x",
    trip: { origin: casa, destination: como, stops: [] },
  },
] as unknown as TripHistoryEntry[];

describe("pacchetto C — meno quota nella ricerca luoghi", () => {
  it("Google solo da 3 caratteri, attesa prudente", () => {
    expect(PLACE_SEARCH_MIN_CHARS).toBe(3);
    expect(PLACE_SEARCH_DEBOUNCE_MS).toBeGreaterThanOrEqual(400);
    expect(shouldQueryGoogle("co")).toBe(false);
    expect(shouldQueryGoogle("  co ")).toBe(false);
    expect(shouldQueryGoogle("com")).toBe(true);
    expect(shouldQueryGoogle("Como")).toBe(true);
  });

  it("normalizza per confronti e cache", () => {
    expect(normalizePlaceQuery("  Città   di  Como ")).toBe("citta di como");
  });

  it("posti salvati e recenti senza Google, anche con 2 caratteri", () => {
    const known = collectKnownPlaces(saved, history);
    // Casa salvata e in cronologia: una sola volta, prima i salvati.
    expect(known.map((k) => k.place.label)).toEqual(["Casa", "Como"]);
    const found = localPlaceSuggestions("ca", known);
    expect(found).toHaveLength(1);
    expect(found[0].source).toBe("saved");
    expect(found[0].location).toEqual(casa.location);
    expect(found[0].secondaryText).toContain("Posto salvato");
    expect(localPlaceSuggestions("c", known)).toEqual([]);
    expect(localPlaceSuggestions("xyz", known)).toEqual([]);
  });

  it("unisce locali e Google senza doppioni, locali prima", () => {
    const local = localPlaceSuggestions("como", collectKnownPlaces([], history));
    const merged = mergePlaceSuggestions(local, [
      {
        placeId: "pid-como",
        primaryText: "Como",
        fullText: "Como CO",
        source: "google",
      },
      {
        placeId: "pid-altro",
        primaryText: "Comerio",
        fullText: "Comerio VA",
        source: "google",
      },
    ]);
    expect(merged.map((s) => s.placeId)).toEqual(["pid-como", "pid-altro"]);
    expect(merged[0].source).toBe("saved");
  });

  it("cache solo di sessione: riusa entro 60s, poi torna live", () => {
    let now = 1_000;
    const cache = new SessionSuggestionCache<string>(
      PLACE_SEARCH_CACHE_TTL_MS,
      () => now,
    );
    cache.set("Como", "risposta");
    expect(cache.get("  como ")).toBe("risposta");
    now += PLACE_SEARCH_CACHE_TTL_MS + 1;
    expect(cache.get("como")).toBeNull();
  });

  it("richieste identiche in corso: una sola chiamata", async () => {
    const inFlight = new Map<string, Promise<string>>();
    const factory = vi.fn(async () => "ok");
    const [a, b] = await Promise.all([
      dedupeInFlight(inFlight, "Como", factory),
      dedupeInFlight(inFlight, " como ", factory),
    ]);
    expect(a).toBe("ok");
    expect(b).toBe("ok");
    expect(factory).toHaveBeenCalledTimes(1);
    // Finita la prima, una nuova richiesta può ripartire.
    await dedupeInFlight(inFlight, "como", factory);
    expect(factory).toHaveBeenCalledTimes(2);
  });
});
