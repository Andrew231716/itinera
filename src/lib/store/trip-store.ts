"use client";

import { create } from "zustand";
import { routingSignature } from "@/lib/routing/trip-signature";
import { nanoid } from "nanoid";
import {
  createEmptyTrip,
  DEFAULT_ROAD_PREFERENCES,
  type CustomExclusion,
  type GeoZoneExclusion,
  type PlaceRef,
  type RoadPreferences,
  type TravelMode,
  type TripDraft,
  type TripStop,
} from "@/lib/types/trip";
import type { ComputedRoute } from "@/lib/types/route";
import { getTripRepository } from "@/lib/storage/trip-repository";
import {
  clearTripHistory,
  listTripHistory,
  recordTripHistory,
  removeTripHistoryEntry,
  type TripHistoryEntry,
} from "@/lib/storage/trip-history";
import { isValidPolygon } from "@/lib/utils/geometry";
import { createPointExclusion } from "@/lib/routing/exclusion-helpers";
import type { ParkingSpot } from "@/lib/parking/types";
import { parkingSpotToPlaceRef } from "@/lib/parking/place-ref";
import type { FuelStation } from "@/lib/fuel/types";
import { fuelStationToPlaceRef } from "@/lib/fuel/place-ref";
import type {
  NavigationRuntime,
  NavProgress,
} from "@/lib/navigation/types";
import { stopNavigationSpeech } from "@/lib/navigation/voice";
import { detectNavPlatform } from "@/lib/navigation/platform";
import { releaseWakeLock } from "@/lib/navigation/wake-lock";
import {
  tripDraftToGiroSeed,
  type GiroSeed,
} from "@/lib/giro/trip-to-giro";
import {
  writeNavHudSide,
  type NavHudSide,
} from "@/lib/navigation/hud-side";

export type MapPickTarget =
  | "origin"
  | "destination"
  | "stop"
  | "exclusion_point"
  | "exclusion_zone"
  | null;

export type PanelTab =
  | "itinerary"
  | "giro"
  | "preferences"
  | "exclusions"
  | "summary"
  | "parking"
  | "fuel"
  | "navigate"
  | "assistant"
  | "setup"
  | "saved";

const IDLE_NAVIGATION: NavigationRuntime = {
  status: "idle",
  voiceEnabled: true,
  followMap: true,
  northUp: false,
  overview: false,
  hudSide: "left",
  recalculating: false,
  nextWaypointIndex: 0,
  lastArrivedWaypointId: null,
  position: null,
  headingDeg: null,
  compassHeadingDeg: null,
  accuracyMeters: null,
  speedMps: null,
  progress: null,
  error: null,
  lastSpokenManeuverId: null,
  lastSpokenAlertId: null,
  alerts: {
    alerts: [],
    speedLimitKmh: null,
    nextAlert: null,
    metersToNextAlert: null,
    fetchedAt: null,
    source: "none",
    attribution: "© OpenStreetMap contributors",
  },
  wakeLockActive: false,
  wakeLockMode: "inactive",
  platform: "web",
};

interface TripState {
  trip: TripDraft;
  routes: ComputedRoute[];
  routeLimitations: string[];
  routeMode: "idle" | "loading" | "live" | "demo" | "error";
  routeError: string | null;
  mapsMode: "unknown" | "live" | "demo";
  browserMapsKey: string | null;
  mapsMapId: string | null;
  mapPickTarget: MapPickTarget;
  activePanel: PanelTab;
  mobilePanelOpen: boolean;
  exclusionDraftPoints: { lat: number; lng: number }[];
  savedTrips: TripDraft[];
  tripHistory: TripHistoryEntry[];
  /** One-shot seed for GiroPanel (from cronologia / viaggi salvati). */
  giroSeed: GiroSeed | null;

  /** Nearby parking results for the active search center */
  parkingSpots: ParkingSpot[];
  selectedParkingId: string | null;
  parkingCenter: { lat: number; lng: number; label: string } | null;
  /** Bumps when a new parking search is requested (destination / AI / manual) */
  parkingSearchNonce: number;

  /** Nearby fuel stations for the active search center / corridor */
  fuelStations: FuelStation[];
  selectedFuelId: string | null;
  fuelCenter: { lat: number; lng: number; label: string } | null;
  /** Bumps when a new fuel search is requested (AI / manual / GPS) */
  fuelSearchNonce: number;

  /** In-app guided navigation along the selected Itinera route */
  navigation: NavigationRuntime;

  setActivePanel: (tab: PanelTab) => void;
  setMobilePanelOpen: (open: boolean) => void;
  setMapPickTarget: (target: MapPickTarget) => void;
  setTitle: (title: string) => void;
  undoTripChange: () => void;
  canUndo: boolean;
  routeNeedsUpdate: boolean;
  updateStopDetails: (id: string, patch: Partial<Pick<TripStop, "dwellMinutes" | "notes">>) => void;
  setOrigin: (place: PlaceRef | null) => void;
  setDestination: (place: PlaceRef | null) => void;
  swapOriginDestination: () => void;
  addStop: (place: PlaceRef) => void;
  /**
   * Extend the trip: previous destination becomes the next intermediate stop,
   * and `place` becomes the new final destination.
   */
  pushStopAsDestination: (place: PlaceRef) => void;
  updateStop: (id: string, place: PlaceRef) => void;
  removeStop: (id: string) => void;
  clearStops: () => void;
  clearExclusions: () => void;
  resetPreferences: () => void;
  clearParkingResults: () => void;
  clearFuelResults: () => void;
  reorderStops: (fromIndex: number, toIndex: number) => void;
  /**
   * Replace OD + stops from an ordered visit list (last = destination).
   * Used by the Giro (multi-address) planner.
   */
  applyGiro: (payload: {
    origin: PlaceRef;
    orderedVisits: PlaceRef[];
    departureAt: string | null;
    /** When false, keep the Giro order (e.g. hard locks). Default: middles >= 2 */
    optimizeStopOrder?: boolean;
  }) => void;
  /** Reorder intermediate stops to match an optimized index list. */
  applyOptimizedStopOrder: (order: number[]) => void;
  setDepartureAt: (iso: string | null) => void;
  setPlanning: (patch: Pick<TripDraft, "arrivalBy" | "costs">) => void;
  setTravelMode: (mode: TravelMode) => void;
  setPreferences: (patch: Partial<RoadPreferences>) => void;
  setOptimizeStopOrder: (value: boolean) => void;
  addExclusion: (exclusion: CustomExclusion) => void;
  updateExclusion: (id: string, patch: Partial<CustomExclusion>) => void;
  removeExclusion: (id: string) => void;
  pushExclusionDraftPoint: (lat: number, lng: number) => void;
  clearExclusionDraft: () => void;
  finalizeGeoZone: (label: string) => void;
  handleMapClick: (lat: number, lng: number) => void;
  setSelectedRoute: (routeId: string | null) => void;
  setRoutesResult: (payload: {
    routes: ComputedRoute[];
    limitations: string[];
    mode: "live" | "demo";
  }) => void;
  setRouteLoading: () => void;
  setRouteError: (message: string) => void;
  clearRoutes: () => void;
  setMapsConfig: (
    mode: "live" | "demo",
    browserKey: string | null,
    mapId?: string | null,
  ) => void;
  loadTrip: (trip: TripDraft) => void;
  /** Restore a previously downloaded offline pack (trip + routes). */
  loadOfflinePack: (pack: {
    trip: TripDraft;
    routes: ComputedRoute[];
    selectedRouteId: string | null;
  }) => void;
  resetTrip: () => void;
  persistTrip: () => Promise<import("@/lib/storage/data-labels").SaveDestination>;
  refreshSavedTrips: () => Promise<void>;
  duplicateCurrentTrip: () => Promise<void>;
  removeSavedTrip: (id: string) => Promise<void>;
  lastRemovedTrip: TripDraft | null;
  undoSavedTripDeletion: () => Promise<void>;
  refreshTripHistory: () => void;
  loadHistoryEntry: (entry: TripHistoryEntry) => void;
  /** Open a trip in the Giro editor (cronologia / salvati). */
  openTripInGiro: (trip: TripDraft) => void;
  consumeGiroSeed: () => GiroSeed | null;
  removeHistoryEntry: (id: string) => void;
  clearHistory: () => void;

  setParkingSpots: (spots: ParkingSpot[]) => void;
  selectParking: (id: string | null) => void;
  /** Search parking near a place and open the parking panel */
  requestParkingNear: (center: {
    lat: number;
    lng: number;
    label: string;
  }) => void;
  /** Apply selected parking as destination or as an intermediate stop */
  applySelectedParking: (mode: "destination" | "stop") => void;

  setFuelStations: (stations: FuelStation[]) => void;
  selectFuel: (id: string | null) => void;
  /** Open fuel panel for corridor search (uses origin→destination when set) */
  openFuelPanel: () => void;
  /** Search fuel stations near a place and open the fuel panel */
  requestFuelNear: (center: {
    lat: number;
    lng: number;
    label: string;
  }) => void;
  /** Apply selected fuel station as destination or as an intermediate stop */
  applySelectedFuel: (mode: "destination" | "stop") => void;

  startNavigation: () => void;
  stopNavigation: () => void;
  setNavigationVoice: (enabled: boolean) => void;
  setNavigationFollowMap: (enabled: boolean) => void;
  setNavigationNorthUp: (enabled: boolean) => void;
  setNavigationOverview: (enabled: boolean) => void;
  setNavigationHudSide: (side: NavHudSide) => void;
  setNavigationRecalculating: (busy: boolean) => void;
  recenterNavigation: () => void;
  setNavigationCompassHeading: (headingDeg: number | null) => void;
  setNavigationWakeLock: (state: {
    active: boolean;
    mode: NavigationRuntime["wakeLockMode"];
  }) => void;
  updateNavigationFix: (fix: {
    position: { lat: number; lng: number };
    headingDeg: number | null;
    accuracyMeters: number | null;
    speedMps: number | null;
  }) => void;
  setNavigationProgress: (progress: NavProgress) => void;
  markNavigationSpoken: (maneuverId: string) => void;
  setNavigationAlerts: (alerts: import("@/lib/navigation/alerts").NavAlertSnapshot) => void;
  markNavigationAlertSpoken: (alertId: string) => void;
  /** Advance past an intermediate stop (continue toward next / destination). */
  advancePastWaypoint: (arrivedId: string, nextIndex: number) => void;
}

function touch(trip: TripDraft): TripDraft {
  return {
    ...trip,
    meta: { ...trip.meta, updatedAt: new Date().toISOString() },
  };
}

function placeFromMapClick(lat: number, lng: number): PlaceRef {
  return {
    id: nanoid(),
    label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    location: { lat, lng },
    source: "map_click",
  };
}

const undoHistory: TripDraft[] = [];
let restoringUndo = false;

export const useTripStore = create<TripState>((set, get) => ({
  trip: createEmptyTrip("Il mio itinerario"),
  routes: [],
  routeLimitations: [],
  routeMode: "idle",
  routeError: null,
  mapsMode: "unknown",
  browserMapsKey: null,
  mapsMapId: null,
  mapPickTarget: null,
  activePanel: "itinerary",
  mobilePanelOpen: true,
  exclusionDraftPoints: [],
  savedTrips: [],
  lastRemovedTrip: null,
  tripHistory: [],
  giroSeed: null,
  parkingSpots: [],
  selectedParkingId: null,
  parkingCenter: null,
  parkingSearchNonce: 0,
  fuelStations: [],
  selectedFuelId: null,
  fuelCenter: null,
  fuelSearchNonce: 0,
  navigation: { ...IDLE_NAVIGATION },

  setActivePanel: (tab) => set({ activePanel: tab }),
  setMobilePanelOpen: (open) => set({ mobilePanelOpen: open }),
  setMapPickTarget: (target) =>
    set({
      mapPickTarget: target,
      exclusionDraftPoints:
        target === "exclusion_zone" ? get().exclusionDraftPoints : [],
    }),

  canUndo: false,
  routeNeedsUpdate: false,
  undoTripChange: () => {
    const previous = undoHistory.pop();
    if (previous) {
      restoringUndo = true;
      set({ trip: touch(previous), canUndo: undoHistory.length > 0 });
      restoringUndo = false;
    }
  },
  updateStopDetails: (id, patch) => set(s => ({ trip: touch({ ...s.trip, stops: s.trip.stops.map(stop => stop.id === id ? { ...stop, ...patch } : stop) }) })),

  setTitle: (title) =>
    set((s) => ({ trip: touch({ ...s.trip, meta: { ...s.trip.meta, title } }) })),

  setOrigin: (place) =>
    set((s) => ({
      trip: touch({ ...s.trip, origin: place }),
      mapPickTarget: null,
    })),

  setDestination: (place) =>
    set((s) => ({
      trip: touch({ ...s.trip, destination: place }),
      mapPickTarget: null,
      // Keep a suggested parking center, but do not open the panel or
      // trigger a search — the user starts that from Parcheggi explicitly.
      ...(place
        ? {
            parkingCenter: {
              lat: place.location.lat,
              lng: place.location.lng,
              label: place.label,
            },
          }
        : {}),
    })),

  swapOriginDestination: () =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        origin: s.trip.destination,
        destination: s.trip.origin,
      }),
      routes: [],
      routeMode: "idle",
    })),

  addStop: (place) =>
    set((s) => {
      const stop: TripStop = { id: nanoid(), place };
      return {
        trip: touch({ ...s.trip, stops: [...s.trip.stops, stop] }),
        mapPickTarget: null,
        routes: [],
        routeMode: "idle",
      };
    }),

  pushStopAsDestination: (place) =>
    set((s) => {
      const prevDest = s.trip.destination;
      const stops = [...s.trip.stops];
      if (prevDest) {
        stops.push({ id: nanoid(), place: prevDest });
      }
      return {
        trip: touch({
          ...s.trip,
          stops,
          destination: place,
        }),
        mapPickTarget: null,
        parkingCenter: {
          lat: place.location.lat,
          lng: place.location.lng,
          label: place.label,
        },
        routes: [],
        routeMode: "idle",
      };
    }),

  updateStop: (id, place) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        stops: s.trip.stops.map((st) =>
          st.id === id ? { ...st, place } : st,
        ),
      }),
      routes: [],
      routeMode: "idle",
    })),

  removeStop: (id) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        stops: s.trip.stops.filter((st) => st.id !== id),
      }),
      routes: [],
      routeMode: "idle",
    })),

  clearStops: () =>
    set((s) => ({
      trip: touch({ ...s.trip, stops: [] }),
      routes: [],
      routeMode: "idle",
    })),

  clearExclusions: () =>
    set((s) => ({
      trip: touch({ ...s.trip, exclusions: [] }),
      exclusionDraftPoints: [],
      mapPickTarget: null,
    })),

  resetPreferences: () =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        preferences: { ...DEFAULT_ROAD_PREFERENCES },
      }),
    })),

  clearParkingResults: () =>
    set({
      parkingSpots: [],
      selectedParkingId: null,
      parkingCenter: null,
    }),

  clearFuelResults: () =>
    set({
      fuelStations: [],
      selectedFuelId: null,
      fuelCenter: null,
    }),

  applyGiro: ({ origin, orderedVisits, departureAt, optimizeStopOrder }) => {
    if (orderedVisits.length === 0) return;
    const destination = orderedVisits[orderedVisits.length - 1];
    const middles = orderedVisits.slice(0, -1);
    const stops: TripStop[] = middles.map((place) => ({
      id: nanoid(),
      place,
    }));
    set({
      trip: touch({
        ...get().trip,
        origin,
        destination,
        stops,
        departureAt,
        // Already ordered by proximity; only refine when caller allows it.
        optimizeStopOrder:
          optimizeStopOrder ?? middles.length >= 2,
      }),
      routes: [],
      routeMode: "idle",
      routeError: null,
      mapPickTarget: null,
      parkingCenter: {
        lat: destination.location.lat,
        lng: destination.location.lng,
        label: destination.label,
      },
    });
  },

  applyOptimizedStopOrder: (order) =>
    set((s) => {
      if (order.length !== s.trip.stops.length) return s;
      const next = order
        .map((i) => s.trip.stops[i])
        .filter((x): x is TripStop => Boolean(x));
      if (next.length !== s.trip.stops.length) return s;
      return {
        trip: touch({ ...s.trip, stops: next, optimizeStopOrder: false }),
      };
    }),

  reorderStops: (fromIndex, toIndex) =>
    set((s) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= s.trip.stops.length ||
        toIndex >= s.trip.stops.length
      ) {
        return s;
      }
      const stops = [...s.trip.stops];
      const [moved] = stops.splice(fromIndex, 1);
      stops.splice(toIndex, 0, moved);
      return {
        trip: touch({ ...s.trip, stops }),
        routes: [],
        routeMode: "idle",
      };
    }),

  setPlanning: (patch) => set(s => ({ trip: touch({ ...s.trip, ...patch }) })),

  setDepartureAt: (iso) =>
    set((s) => ({ trip: touch({ ...s.trip, departureAt: iso }) })),

  setTravelMode: (mode) =>
    set((s) => ({
      trip: touch({ ...s.trip, travelMode: mode }),
      routes: [],
      routeMode: "idle",
    })),

  setPreferences: (patch) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        preferences: { ...s.trip.preferences, ...patch },
      }),
      routes: [],
      routeMode: "idle",
    })),

  setOptimizeStopOrder: (value) =>
    set((s) => ({
      trip: touch({ ...s.trip, optimizeStopOrder: value }),
    })),

  addExclusion: (exclusion) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        exclusions: [...s.trip.exclusions, exclusion],
      }),
      mapPickTarget: null,
      routes: [],
      routeMode: "idle",
    })),

  updateExclusion: (id, patch) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        exclusions: s.trip.exclusions.map((e) =>
          e.id === id ? ({ ...e, ...patch } as CustomExclusion) : e,
        ),
      }),
      routes: [],
      routeMode: "idle",
    })),

  removeExclusion: (id) =>
    set((s) => ({
      trip: touch({
        ...s.trip,
        exclusions: s.trip.exclusions.filter((e) => e.id !== id),
      }),
      routes: [],
      routeMode: "idle",
    })),

  pushExclusionDraftPoint: (lat, lng) =>
    set((s) => ({
      exclusionDraftPoints: [...s.exclusionDraftPoints, { lat, lng }],
    })),

  clearExclusionDraft: () => set({ exclusionDraftPoints: [] }),

  finalizeGeoZone: (label) => {
    const points = get().exclusionDraftPoints;
    if (points.length < 3) return;
    const validity = isValidPolygon(points);
    if (!validity.valid) return;
    const zone: GeoZoneExclusion = {
      id: nanoid(),
      kind: "geo_zone",
      label: label || "Zona esclusa",
      strength: "hard",
      polygon: points,
      createdAt: new Date().toISOString(),
    };
    get().addExclusion(zone);
    set({ exclusionDraftPoints: [], mapPickTarget: null });
  },

  handleMapClick: (lat, lng) => {
    const target = get().mapPickTarget;
    if (!target) return;
    const place = placeFromMapClick(lat, lng);

    switch (target) {
      case "origin":
        get().setOrigin(place);
        break;
      case "destination":
        get().setDestination(place);
        break;
      case "stop":
        // Map-picked "tappa" extends the trip: last place becomes destination.
        get().pushStopAsDestination(place);
        break;
      case "exclusion_point": {
        get().addExclusion(
          createPointExclusion({
            id: nanoid(),
            kind: "address",
            label: place.label,
            place,
          }),
        );
        break;
      }
      case "exclusion_zone":
        get().pushExclusionDraftPoint(lat, lng);
        break;
    }
  },

  setSelectedRoute: (routeId) =>
    set((s) => ({
      trip: touch({ ...s.trip, selectedRouteId: routeId }),
    })),

  setRoutesResult: ({ routes, limitations, mode }) => {
    const state = get();
    const navLive =
      state.navigation.status === "navigating" ||
      state.navigation.status === "off_route" ||
      state.navigation.status === "starting" ||
      state.navigation.status === "arrived";

    const preferred =
      routes.find((r) => r.isConformant === true) ?? routes[0] ?? null;

    // During driving, keep the same alternative index so a quiet traffic
    // refresh does not snap the user onto another route.
    let selectedId = preferred?.id ?? null;
    if (navLive && state.trip.selectedRouteId) {
      const prevIdx = state.routes.findIndex(
        (r) => r.id === state.trip.selectedRouteId,
      );
      if (prevIdx >= 0 && routes[prevIdx]) {
        selectedId = routes[prevIdx].id;
      }
    }

    const selected =
      routes.find((r) => r.id === selectedId) ?? preferred ?? null;
    const nextTrip = touch({
      ...state.trip,
      selectedRouteId: selected?.id ?? null,
    });

    set({
      routes,
      routeNeedsUpdate: false,
      routeLimitations: limitations,
      routeMode: mode,
      routeError: null,
      trip: nextTrip,
    });

    // Auto-cronologia: solo calcoli con almeno un percorso reale.
    // Skip while navigating — traffic refreshes must not spam history.
    if (
      !navLive &&
      routes.length > 0 &&
      nextTrip.origin &&
      nextTrip.destination
    ) {
      const toll =
        selected?.tolls?.estimatedPrice ??
        selected?.tolls?.michelin?.estimatedPrice;
      recordTripHistory({
        trip: nextTrip,
        routeSummary: {
          label: selected?.label,
          distanceMeters: selected?.distanceMeters,
          durationSeconds: selected?.durationSeconds,
          tollEstimate: toll,
          tollCurrency:
            selected?.tolls?.currencyCode ??
            selected?.tolls?.michelin?.currencyCode,
          mode,
        },
      });
      set({ tripHistory: listTripHistory() });
    }
  },

  setRouteLoading: () => {
    const status = get().navigation.status;
    const navLive =
      status === "navigating" ||
      status === "off_route" ||
      status === "starting";
    // Quiet refresh while driving: keep showing the live route (no banner flicker).
    if (navLive) {
      set({ routeError: null });
      return;
    }
    set({ routeMode: "loading", routeError: null });
  },

  setRouteError: (message) => {
    const status = get().navigation.status;
    const navLive =
      status === "navigating" ||
      status === "off_route" ||
      status === "starting" ||
      status === "arrived";
    // Never wipe the active route under the driver on a failed refresh/recalc.
    if (navLive) {
      set((s) => ({
        routeError: message,
        routeMode:
          s.routeMode === "loading" || s.routeMode === "error"
            ? "live"
            : s.routeMode,
      }));
      return;
    }
    set({ routeMode: "error", routeError: message, routes: [] });
  },

  clearRoutes: () =>
    set((s) => ({
      routes: [],
      routeLimitations: [],
      routeMode: "idle",
      routeError: null,
      trip: touch({ ...s.trip, selectedRouteId: null }),
    })),

  setMapsConfig: (mode, browserKey, mapId) =>
    set({
      mapsMode: mode,
      browserMapsKey: browserKey,
      mapsMapId: mapId ?? null,
    }),

  loadTrip: (trip) =>
    set({
      trip,
      routes: [],
      routeLimitations: [],
      routeMode: "idle",
      routeError: null,
    }),

  loadOfflinePack: (pack) =>
    set({
      trip: {
        ...pack.trip,
        selectedRouteId:
          pack.selectedRouteId ?? pack.routes[0]?.id ?? null,
      },
      routes: pack.routes,
      routeLimitations: [
        "Percorso caricato offline: le indicazioni usano i dati scaricati (senza ricalcolo live).",
      ],
      routeMode: pack.routes.length ? "live" : "idle",
      routeError: null,
      activePanel: "summary",
      mobilePanelOpen: true,
    }),

  resetTrip: () => {
    const previous = structuredClone(get().trip);
    stopNavigationSpeech();
    set({
      trip: createEmptyTrip("Il mio itinerario"),
      routes: [],
      routeLimitations: [],
      routeMode: "idle",
      routeError: null,
      exclusionDraftPoints: [],
      mapPickTarget: null,
      parkingSpots: [],
      selectedParkingId: null,
      parkingCenter: null,
      fuelStations: [],
      selectedFuelId: null,
      fuelCenter: null,
      navigation: { ...IDLE_NAVIGATION },
      giroSeed: null,
    });
    undoHistory.push(previous);
    set({ canUndo: true });
  },

  persistTrip: async () => {
    const repo = getTripRepository();
    const draft = get().trip;
    if (repo.saveDetailed) {
      const { trip: saved, destination } = await repo.saveDetailed(draft);
      if (get().trip === draft) set({ trip: saved });
      await get().refreshSavedTrips();
      return destination;
    }
    const saved = await repo.save(draft);
    if (get().trip === draft) set({ trip: saved });
    await get().refreshSavedTrips();
    return "local_only" as const;
  },

  refreshSavedTrips: async () => {
    const repo = getTripRepository();
    const savedTrips = await repo.list();
    set({ savedTrips });
  },

  duplicateCurrentTrip: async () => {
    const repo = getTripRepository();
    await repo.save(get().trip);
    const copy = await repo.duplicate(get().trip.meta.id);
    if (copy) {
      set({ trip: copy, routes: [], routeMode: "idle" });
      await get().refreshSavedTrips();
    }
  },

  undoSavedTripDeletion: async () => {
    const trip = get().lastRemovedTrip;
    if (!trip) return;
    await getTripRepository().save(trip);
    set({ lastRemovedTrip: null });
    await get().refreshSavedTrips();
  },

  removeSavedTrip: async (id) => {
    const repo = getTripRepository();
    const removed = await repo.get(id);
    await repo.remove(id);
    set({ lastRemovedTrip: removed });
    if (get().trip.meta.id === id) {
      get().resetTrip();
    }
    await get().refreshSavedTrips();
  },

  refreshTripHistory: () => {
    set({ tripHistory: listTripHistory() });
  },

  loadHistoryEntry: (entry) => {
    set({
      trip: structuredClone(entry.trip),
      routes: [],
      routeLimitations: [],
      routeMode: "idle",
      routeError: null,
      activePanel: "itinerary",
      mobilePanelOpen: true,
    });
  },

  openTripInGiro: (trip) => {
    const seed = tripDraftToGiroSeed(structuredClone(trip));
    set({
      giroSeed: seed,
      activePanel: "giro",
      mobilePanelOpen: true,
    });
  },

  consumeGiroSeed: () => {
    const seed = get().giroSeed;
    if (seed) set({ giroSeed: null });
    return seed;
  },

  removeHistoryEntry: (id) => {
    removeTripHistoryEntry(id);
    set({ tripHistory: listTripHistory() });
  },

  clearHistory: () => {
    clearTripHistory();
    set({ tripHistory: [] });
  },

  setParkingSpots: (spots) =>
    set((s) => ({
      parkingSpots: spots,
      selectedParkingId:
        s.selectedParkingId && spots.some((p) => p.id === s.selectedParkingId)
          ? s.selectedParkingId
          : null,
    })),

  selectParking: (id) => set({ selectedParkingId: id }),

  requestParkingNear: (center) =>
    set((s) => ({
      parkingCenter: center,
      parkingSearchNonce: s.parkingSearchNonce + 1,
      selectedParkingId: null,
      activePanel: "parking",
      mobilePanelOpen: true,
    })),

  applySelectedParking: (mode) => {
    const { parkingSpots, selectedParkingId } = get();
    const spot = parkingSpots.find((p) => p.id === selectedParkingId);
    if (!spot) return;
    const place = parkingSpotToPlaceRef(spot);
    if (mode === "destination") {
      set((s) => ({
        trip: touch({ ...s.trip, destination: place }),
        mapPickTarget: null,
        activePanel: "itinerary",
        mobilePanelOpen: true,
      }));
    } else {
      get().addStop(place);
      set({ activePanel: "itinerary", mobilePanelOpen: true });
    }
  },

  setFuelStations: (stations) =>
    set((s) => ({
      fuelStations: stations,
      selectedFuelId:
        s.selectedFuelId && stations.some((f) => f.id === s.selectedFuelId)
          ? s.selectedFuelId
          : null,
    })),

  selectFuel: (id) => set({ selectedFuelId: id }),

  openFuelPanel: () =>
    set((s) => ({
      fuelCenter: null,
      fuelSearchNonce: s.fuelSearchNonce + 1,
      selectedFuelId: null,
      activePanel: "fuel",
      mobilePanelOpen: true,
    })),

  requestFuelNear: (center) =>
    set((s) => ({
      fuelCenter: center,
      fuelSearchNonce: s.fuelSearchNonce + 1,
      selectedFuelId: null,
      activePanel: "fuel",
      mobilePanelOpen: true,
    })),

  applySelectedFuel: (mode) => {
    const { fuelStations, selectedFuelId } = get();
    const station = fuelStations.find((f) => f.id === selectedFuelId);
    if (!station) return;
    const place = fuelStationToPlaceRef(station);
    if (mode === "destination") {
      set((s) => ({
        trip: touch({ ...s.trip, destination: place }),
        mapPickTarget: null,
        activePanel: "itinerary",
        mobilePanelOpen: true,
      }));
    } else {
      get().addStop(place);
      set({ activePanel: "itinerary", mobilePanelOpen: true });
    }
  },

  startNavigation: () => {
    const { routes, trip } = get();
    const selected =
      routes.find((r) => r.id === trip.selectedRouteId) ?? routes[0] ?? null;
    if (!selected || selected.decodedPath.length < 2) {
      set({
        navigation: {
          ...IDLE_NAVIGATION,
          status: "error",
          error: "Calcola prima un percorso in Itinera.",
        },
        activePanel: "navigate",
        mobilePanelOpen: true,
      });
      return;
    }
    set({
      navigation: {
        ...IDLE_NAVIGATION,
        status: "starting",
        voiceEnabled: get().navigation.voiceEnabled,
        followMap: true,
        northUp: get().navigation.northUp,
        hudSide: get().navigation.hudSide,
        platform: detectNavPlatform(),
      },
      activePanel: "navigate",
      // Collapse the planning sheet — driving HUD takes over on the map.
      mobilePanelOpen: false,
    });
    // Move to navigating once GPS watch attaches (hook upgrades status)
    setTimeout(() => {
      const nav = get().navigation;
      if (nav.status === "starting") {
        set({ navigation: { ...nav, status: "navigating" } });
      }
    }, 400);
  },

  stopNavigation: () => {
    stopNavigationSpeech();
    void releaseWakeLock();
    set({
      navigation: {
        ...IDLE_NAVIGATION,
        voiceEnabled: get().navigation.voiceEnabled,
        platform: detectNavPlatform(),
      },
      mobilePanelOpen: true,
      activePanel: "summary",
    });
  },

  setNavigationVoice: (enabled) =>
    set((s) => {
      if (!enabled) stopNavigationSpeech();
      return { navigation: { ...s.navigation, voiceEnabled: enabled } };
    }),

  setNavigationFollowMap: (enabled) =>
    set((s) => ({ navigation: { ...s.navigation, followMap: enabled } })),

  setNavigationNorthUp: (enabled) =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        northUp: enabled,
        // Re-lock camera when toggling orientation mode
        followMap: true,
        overview: false,
      },
    })),

  setNavigationOverview: (enabled) =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        overview: enabled,
        followMap: enabled ? false : s.navigation.followMap,
      },
    })),

  setNavigationHudSide: (side) => {
    writeNavHudSide(side);
    set((s) => ({
      navigation: { ...s.navigation, hudSide: side },
    }));
  },

  setNavigationRecalculating: (busy) =>
    set((s) => ({
      navigation: { ...s.navigation, recalculating: busy },
    })),

  recenterNavigation: () =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        followMap: true,
        overview: false,
      },
    })),

  setNavigationCompassHeading: (headingDeg) =>
    set((s) => ({
      navigation: { ...s.navigation, compassHeadingDeg: headingDeg },
    })),

  setNavigationWakeLock: ({ active, mode }) =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        wakeLockActive: active,
        wakeLockMode: mode,
      },
    })),

  updateNavigationFix: (fix) =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        position: fix.position,
        headingDeg: fix.headingDeg,
        accuracyMeters: fix.accuracyMeters,
        speedMps: fix.speedMps,
        error: null,
        status:
          s.navigation.status === "starting"
            ? "navigating"
            : s.navigation.status === "idle"
              ? "idle"
              : s.navigation.status,
      },
    })),

  setNavigationProgress: (progress) =>
    set((s) => {
      const wasOff = s.navigation.status === "off_route";
      // Hysteresis: require getting closer before clearing off-route.
      const stillOff = wasOff
        ? progress.crossTrackMeters > 45
        : progress.offRoute;
      return {
        navigation: {
          ...s.navigation,
          progress: { ...progress, offRoute: stillOff },
          // Keep committed index at least as far as progress suggests
          nextWaypointIndex: Math.max(
            s.navigation.nextWaypointIndex,
            progress.nextWaypointIndex,
          ),
          status: progress.arrived
            ? "arrived"
            : stillOff
              ? "off_route"
              : s.navigation.status === "arrived"
                ? "arrived"
                : "navigating",
        },
      };
    }),

  markNavigationSpoken: (maneuverId) =>
    set((s) => ({
      navigation: { ...s.navigation, lastSpokenManeuverId: maneuverId },
    })),

  setNavigationAlerts: (alerts) =>
    set((s) => ({
      navigation: { ...s.navigation, alerts },
    })),

  markNavigationAlertSpoken: (alertId) =>
    set((s) => ({
      navigation: { ...s.navigation, lastSpokenAlertId: alertId },
    })),

  advancePastWaypoint: (arrivedId, nextIndex) =>
    set((s) => ({
      navigation: {
        ...s.navigation,
        lastArrivedWaypointId: arrivedId,
        nextWaypointIndex: Math.max(nextIndex, s.navigation.nextWaypointIndex),
      },
    })),
}));


// A single guard covers all editors, map picks and programmatic trip changes.
useTripStore.subscribe((state, previous) => {
  if (state.trip === previous.trip) return;
  const changed = routingSignature(state.trip) !== routingSignature(previous.trip);
  const switchedTrip = state.trip.meta.id !== previous.trip.meta.id;
  const planningChanged = JSON.stringify([state.trip.meta.title, state.trip.arrivalBy, state.trip.costs]) !== JSON.stringify([previous.trip.meta.title, previous.trip.arrivalBy, previous.trip.costs]);
  if (!changed && !switchedTrip && !planningChanged) return;
  if (!restoringUndo && !switchedTrip) {
    undoHistory.push(structuredClone(previous.trip));
    if (undoHistory.length > 20) undoHistory.shift();
  } else if (switchedTrip) {
    undoHistory.length = 0;
  }
  // A loaded offline pack or successful reroute brings its own matching routes.
  const freshRoutes = state.routes !== previous.routes && state.routes.length > 0;
  const invalidate = !freshRoutes && (changed || switchedTrip);
  if (invalidate) stopNavigationSpeech();
  useTripStore.setState({
    canUndo: undoHistory.length > 0,
    ...(invalidate ? {
      routes: [], routeMode: "idle", routeError: null, routeLimitations: [],
      routeNeedsUpdate: !switchedTrip && (previous.routes.length > 0 || previous.routeNeedsUpdate || previous.routeMode === "loading"),
      navigation: { ...IDLE_NAVIGATION },
    } : {}),
  });
});
