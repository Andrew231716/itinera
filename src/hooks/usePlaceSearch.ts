"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlaceSuggestion } from "@/lib/types/route";
import type { PlaceRef } from "@/lib/types/trip";
import { listSavedPlaces } from "@/lib/storage/saved-places";
import { listTripHistory } from "@/lib/storage/trip-history";
import {
  PLACE_SEARCH_DEBOUNCE_MS,
  SessionSuggestionCache,
  collectKnownPlaces,
  dedupeInFlight,
  localPlaceSuggestions,
  mergePlaceSuggestions,
  shouldQueryGoogle,
} from "@/lib/places/search-economy";

interface AutocompleteResponse {
  mode: "live" | "demo";
  suggestions: PlaceSuggestion[];
}

/**
 * Cache di sessione condivisa tra i campi (partenza, tappe, arrivo):
 * solo in memoria, 60 secondi, mai su disco (termini Google Places).
 */
const sessionCache = new SessionSuggestionCache<AutocompleteResponse>();
const inFlight = new Map<string, Promise<AutocompleteResponse>>();

async function fetchAutocomplete(
  query: string,
): Promise<AutocompleteResponse> {
  const cached = sessionCache.get(query);
  if (cached) return cached;
  return dedupeInFlight(inFlight, query, async () => {
    const res = await fetch(
      `/api/places/autocomplete?q=${encodeURIComponent(query)}`,
    );
    const data = (await res.json()) as AutocompleteResponse & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error ?? "Ricerca non disponibile.");
    }
    const result: AutocompleteResponse = {
      mode: data.mode,
      suggestions: data.suggestions ?? [],
    };
    sessionCache.set(query, result);
    return result;
  });
}

export function usePlaceSearch() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"live" | "demo" | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sequence = useRef(0);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      sequence.current++;
    },
    [],
  );

  const search = useCallback((value: string) => {
    const request = ++sequence.current;
    setQuery(value);
    setError(null);
    if (timerRef.current) clearTimeout(timerRef.current);

    // Posti salvati e recenti: subito, senza chiamare Google.
    const local = localPlaceSuggestions(
      value,
      collectKnownPlaces(listSavedPlaces(), listTripHistory()),
    );
    setSuggestions(local);

    if (!shouldQueryGoogle(value)) {
      setLoading(false);
      return;
    }

    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await fetchAutocomplete(value.trim());
        if (request !== sequence.current) return;
        setMode(data.mode);
        setSuggestions(mergePlaceSuggestions(local, data.suggestions));
      } catch (err) {
        if (request !== sequence.current) return;
        setError(
          err instanceof Error && err.message
            ? err.message
            : "Errore di rete durante la ricerca.",
        );
        // I suggerimenti locali restano visibili anche se Google non risponde.
        setSuggestions(local);
      } finally {
        if (request === sequence.current) setLoading(false);
      }
    }, PLACE_SEARCH_DEBOUNCE_MS);
  }, []);

  const resolvePlace = useCallback(
    async (suggestion: PlaceSuggestion): Promise<PlaceRef | null> => {
      const request = ++sequence.current;
      if (timerRef.current) clearTimeout(timerRef.current);
      setError(null);
      // Coordinate già note (demo o posto salvato/recente): nessuna
      // chiamata "dettagli" a Google, quota risparmiata.
      if (suggestion.location && suggestion.source !== "google") {
        setSuggestions([]);
        return {
          id: suggestion.placeId,
          label: suggestion.primaryText,
          address: suggestion.fullText,
          placeId: suggestion.placeId,
          location: suggestion.location,
          source: suggestion.source === "demo" ? "demo" : "places",
        };
      }
      setLoading(true);
      try {
        const res = await fetch(
          `/api/places/details?placeId=${encodeURIComponent(suggestion.placeId)}`,
        );
        const data = await res.json();
        if (request !== sequence.current) return null;
        if (!res.ok) {
          setError(data.error ?? "Dettagli località non disponibili.");
          return null;
        }
        return data.place as PlaceRef;
      } catch {
        if (request !== sequence.current) return null;
        setError("Impossibile risolvere la località.");
        return null;
      } finally {
        if (request === sequence.current) {
          setLoading(false);
          setSuggestions([]);
        }
      }
    },
    [],
  );

  const clear = useCallback(() => {
    sequence.current++;
    if (timerRef.current) clearTimeout(timerRef.current);
    setLoading(false);
    setQuery("");
    setSuggestions([]);
    setError(null);
  }, []);

  return {
    query,
    suggestions,
    loading,
    error,
    mode,
    search,
    resolvePlace,
    clear,
    setQuery,
  };
}
