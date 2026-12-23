"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  CarFront,
  Fuel,
  Heart,
  Home,
  Briefcase,
  MapPin,
  Trash2,
  Navigation,
  History,
  Eraser,
  HardDrive,
} from "lucide-react";
import { useTripStore } from "@/lib/store/trip-store";
import {
  listSavedPlaces,
  removeSavedPlace,
  saveSavedPlace,
  savedPlaceKindLabel,
  type SavedPlace,
  type SavedPlaceKind,
} from "@/lib/storage/saved-places";
import {
  formatOfflineSize,
  listOfflineTrips,
  removeOfflineTrip,
  type OfflineTripPack,
} from "@/lib/storage/offline-trips";
import {
  formatDistance,
  formatDuration,
  formatCurrency,
  formatRelativeIt,
} from "@/lib/utils/format";
import {
  Badge,
  Button,
  EmptyHint,
  Input,
  Label,
  SectionTitle,
} from "@/components/ui/primitives";
import { PanelResetButton } from "@/components/ui/PanelResetButton";
import { PlaceSearch } from "@/components/trip/PlaceSearch";
import { isSupabaseConfigured } from "@/lib/storage/supabase-client";
import {
  CLOUD_NO_ACCOUNT_EXPLANATION,
  CLOUD_NO_ACCOUNT_LABEL,
  CLOUD_OFF_EXPLANATION,
  LOCAL_ONLY_EXPLANATION,
  LOCAL_ONLY_LABEL,
  saveDestinationMessage,
} from "@/lib/storage/data-labels";

const KINDS: Array<{ id: SavedPlaceKind; label: string; icon: typeof Heart }> =
  [
    { id: "parking", label: "Parcheggio", icon: CarFront },
    { id: "fuel", label: "Benzinaio", icon: Fuel },
    { id: "favorite", label: "Preferito", icon: Heart },
    { id: "home", label: "Casa", icon: Home },
    { id: "work", label: "Lavoro", icon: Briefcase },
    { id: "other", label: "Altro", icon: MapPin },
  ];

export function SavedPanel() {
  const lastRemovedTrip = useTripStore((s) => s.lastRemovedTrip);
  const undoSavedTripDeletion = useTripStore((s) => s.undoSavedTripDeletion);
  const [restoreError, setRestoreError] = useState("");
  const trip = useTripStore((s) => s.trip);
  const savedTrips = useTripStore((s) => s.savedTrips);
  const tripHistory = useTripStore((s) => s.tripHistory);
  const loadTrip = useTripStore((s) => s.loadTrip);
  const loadOfflinePack = useTripStore((s) => s.loadOfflinePack);
  const persistTrip = useTripStore((s) => s.persistTrip);
  const refreshSavedTrips = useTripStore((s) => s.refreshSavedTrips);
  const refreshTripHistory = useTripStore((s) => s.refreshTripHistory);
  const removeSavedTrip = useTripStore((s) => s.removeSavedTrip);
  const loadHistoryEntry = useTripStore((s) => s.loadHistoryEntry);
  const openTripInGiro = useTripStore((s) => s.openTripInGiro);
  const removeHistoryEntry = useTripStore((s) => s.removeHistoryEntry);
  const clearHistory = useTripStore((s) => s.clearHistory);
  const resetTrip = useTripStore((s) => s.resetTrip);
  const duplicateCurrentTrip = useTripStore((s) => s.duplicateCurrentTrip);
  const setOrigin = useTripStore((s) => s.setOrigin);
  const setDestination = useTripStore((s) => s.setDestination);
  const addStop = useTripStore((s) => s.addStop);
  const setTitle = useTripStore((s) => s.setTitle);

  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [offlinePacks, setOfflinePacks] = useState<OfflineTripPack[]>([]);
  const [kind, setKind] = useState<SavedPlaceKind>("parking");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<SavedPlaceKind | "all">("all");
  const [saveMessage, setSaveMessage] = useState("");
  const cloudActive = isSupabaseConfigured();

  function saveCurrentTrip() {
    setSaveMessage("Salvataggio…");
    void persistTrip()
      .then(async (destination) => {
        setSaveMessage(saveDestinationMessage(destination));
        await refreshSavedTrips();
      })
      .catch(() =>
        setSaveMessage(
          "Salvataggio non riuscito. Esporta una copia di sicurezza qui sopra.",
        ),
      );
  }

  function reloadPlaces() {
    setPlaces(listSavedPlaces());
  }

  function reloadOffline() {
    setOfflinePacks(listOfflineTrips());
  }

  useEffect(() => {
    reloadPlaces();
    reloadOffline();
    void refreshSavedTrips();
    refreshTripHistory();
  }, [refreshSavedTrips, refreshTripHistory]);

  useEffect(() => {
    const reload = () => { setPlaces(listSavedPlaces()); setOfflinePacks(listOfflineTrips()); };
    window.addEventListener('itinera-library-changed', reload);
    return () => window.removeEventListener('itinera-library-changed', reload);
  }, []);

  const filteredPlaces = useMemo(
    () => (filter === "all" ? places : places.filter((p) => p.kind === filter)),
    [places, filter],
  );

  function handleResetSection() {
    // Only clear the «preferiti» form filters — do not wipe the active trip.
    setLabel("");
    setNote("");
    setKind("parking");
    setFilter("all");
  }

  return (
    <div className="space-y-6">
      {lastRemovedTrip && (
        <div className="workspace-card">
          <p className="text-sm">Eliminato: {lastRemovedTrip.meta.title}</p>
          <Button
            variant="outline"
            onClick={() =>
              void undoSavedTripDeletion().catch(() =>
                setRestoreError("Ripristino non riuscito. Riprova."),
              )
            }
          >
            Annulla eliminazione
          </Button>
          <p role="status">{restoreError}</p>
        </div>
      )}
      <SectionTitle
        title="Salvati"
        subtitle="Offline, cronologia, viaggi memorizzati e posti preferiti"
        action={
          <PanelResetButton
            disabled={
              !label.trim() &&
              !note.trim() &&
              kind === "parking" &&
              filter === "all"
            }
            onClick={handleResetSection}
            label="Reset"
          />
        }
      />

      <section
        className="workspace-card space-y-2"
        aria-label="Dove sono i tuoi dati"
      >
        <h3 className="text-sm font-semibold text-[var(--ink)]">
          Dove sono i tuoi dati
        </h3>
        <p className="text-sm text-[var(--ink-muted)]">
          <Badge tone="neutral">{LOCAL_ONLY_LABEL}</Badge>{" "}
          {LOCAL_ONLY_EXPLANATION}
        </p>
        <p className="text-sm text-[var(--ink-muted)]">
          <Badge tone="neutral">
            {cloudActive ? CLOUD_NO_ACCOUNT_LABEL : "Cloud non attivo"}
          </Badge>{" "}
          {cloudActive
            ? CLOUD_NO_ACCOUNT_EXPLANATION
            : CLOUD_OFF_EXPLANATION}
        </p>
        {saveMessage ? (
          <p role="status" className="text-sm font-medium text-[var(--ink)]">
            {saveMessage}
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
            <HardDrive className="h-4 w-4 text-[var(--brand)]" />
            Viaggi offline
          </h3>
        </div>
        <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
          Percorsi scaricati sul dispositivo (polyline + indicazioni). Aprili
          senza rete e avvia la navigazione Itinera. Scarica dal Riepilogo dopo
          aver calcolato.
        </p>
        {offlinePacks.length === 0 ? (
          <EmptyHint>
            Nessun viaggio offline. Dal Riepilogo usa «Scarica per uso offline».
          </EmptyHint>
        ) : (
          <ul className="space-y-2">
            {offlinePacks.map((pack) => {
              const selected =
                pack.routes.find((r) => r.id === pack.selectedRouteId) ??
                pack.routes[0];
              return (
                <li
                  key={pack.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5"
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => loadOfflinePack(pack)}
                  >
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {pack.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {pack.trip.origin?.label ?? "?"} →{" "}
                      {pack.trip.destination?.label ?? "?"}
                      {selected
                        ? ` · ${formatDistance(selected.distanceMeters)} · ${formatDuration(selected.durationSeconds)}`
                        : ""}
                      {` · ${formatOfflineSize(pack.sizeBytes)}`}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--ink-faint)]">
                      Scaricato {formatRelativeIt(pack.savedAt)}
                    </p>
                  </button>
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => loadOfflinePack(pack)}
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Apri
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        removeOfflineTrip(pack.id);
                        reloadOffline();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Rimuovi
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
            <History className="h-4 w-4 text-[var(--brand)]" />
            Cronologia viaggi
          </h3>
          {tripHistory.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                if (
                  window.confirm(
                    "Vuoi cancellare tutta la cronologia dei percorsi calcolati?",
                  )
                ) {
                  clearHistory();
                }
              }}
            >
              <Eraser className="h-3.5 w-3.5" />
              Svuota
            </Button>
          ) : null}
        </div>
        <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
          Si aggiorna automaticamente a ogni «Calcola percorso». I viaggi
          salvati restano separati (pin manuale sotto).
        </p>

        {tripHistory.length === 0 ? (
          <EmptyHint>
            Nessun percorso in cronologia. Calcola un itinerario per registrarlo
            qui.
          </EmptyHint>
        ) : (
          <ul className="space-y-2">
            {tripHistory.map((entry) => {
              const rs = entry.routeSummary;
              return (
                <li
                  key={entry.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5"
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => loadHistoryEntry(entry)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--ink)]">
                        {entry.trip.origin?.label ?? "?"} →{" "}
                        {entry.trip.destination?.label ?? "?"}
                      </p>
                      <span className="shrink-0 text-[10px] text-[var(--ink-faint)]">
                        {formatRelativeIt(entry.computedAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {entry.trip.meta.title}
                      {entry.trip.stops.length > 0
                        ? ` · ${entry.trip.stops.length} tappe`
                        : ""}
                      {rs?.distanceMeters != null
                        ? ` · ${formatDistance(rs.distanceMeters)}`
                        : ""}
                      {rs?.durationSeconds != null
                        ? ` · ${formatDuration(rs.durationSeconds)}`
                        : ""}
                      {rs?.tollEstimate != null
                        ? ` · ${formatCurrency(
                            rs.tollEstimate,
                            rs.tollCurrency ?? "EUR",
                          )}`
                        : ""}
                    </p>
                  </button>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => loadHistoryEntry(entry)}
                    >
                      Riapri
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openTripInGiro(entry.trip)}
                    >
                      Apri in Giro
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        loadHistoryEntry(entry);
                        saveCurrentTrip();
                      }}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Salva
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeHistoryEntry(entry.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Elimina
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3 border-t border-[var(--line)] pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--ink)]">
            Viaggi salvati
          </h3>
          <Button
            type="button"
            size="sm"
            onClick={saveCurrentTrip}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Salva viaggio attuale
          </Button>
        </div>

        {savedTrips.length === 0 ? (
          <EmptyHint>
            Nessun viaggio salvato. Imposta partenza/arrivo e tocca «Salva
            viaggio attuale», oppure salva dalla cronologia.
          </EmptyHint>
        ) : (
          <ul className="space-y-2">
            {savedTrips.map((t) => (
              <li
                key={t.meta.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5"
              >
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => loadTrip(t)}
                >
                  <p className="text-sm font-medium text-[var(--ink)]">
                    {t.meta.title}
                    {t.meta.id === trip.meta.id ? " · aperto" : ""}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                    {t.origin?.label ?? "?"} → {t.destination?.label ?? "?"}
                    {t.stops.length > 0 ? ` · ${t.stops.length} tappe` : ""}
                  </p>
                </button>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => loadTrip(t)}
                  >
                    Apri
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => openTripInGiro(t)}
                  >
                    Apri in Giro
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void removeSavedTrip(t.meta.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Elimina
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void duplicateCurrentTrip()}
          >
            Duplica attuale
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resetTrip}>
            Nuovo viaggio
          </Button>
        </div>
      </section>

      <section className="space-y-3 border-t border-[var(--line)] pt-4">
        <h3 className="text-sm font-semibold text-[var(--ink)]">
          Parcheggi e posti preferiti
        </h3>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => {
              const Icon = k.icon;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setKind(k.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    kind === k.id
                      ? "bg-[var(--brand)] text-white"
                      : "bg-[var(--surface)] text-[var(--ink-muted)]"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {k.label}
                </button>
              );
            })}
          </div>
          <div>
            <Label>Nome (opzionale)</Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={
                kind === "parking" ? "Es. Garage Como centro" : "Es. Casa mamma"
              }
            />
          </div>
          <div>
            <Label>Nota</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Piano, codice, orario…"
            />
          </div>
          <PlaceSearch
            label="Cerca o usa GPS"
            value={null}
            onSelect={(place) => {
              saveSavedPlace({
                kind,
                label: label.trim() || place.label,
                note: note.trim() || undefined,
                place,
              });
              setLabel("");
              setNote("");
              reloadPlaces();
            }}
          />
          {(trip.origin || trip.destination) && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {trip.origin ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    saveSavedPlace({
                      kind,
                      label: label.trim() || trip.origin!.label,
                      note: note.trim() || undefined,
                      place: trip.origin!,
                    });
                    setLabel("");
                    setNote("");
                    reloadPlaces();
                  }}
                >
                  Salva partenza attuale
                </Button>
              ) : null}
              {trip.destination ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    saveSavedPlace({
                      kind,
                      label: label.trim() || trip.destination!.label,
                      note: note.trim() || undefined,
                      place: trip.destination!,
                    });
                    setLabel("");
                    setNote("");
                    reloadPlaces();
                  }}
                >
                  Salva destinazione attuale
                </Button>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
              filter === "all"
                ? "bg-[var(--brand)] text-white"
                : "bg-[var(--surface-2)] text-[var(--ink-muted)]"
            }`}
          >
            Tutti
          </button>
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setFilter(k.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                filter === k.id
                  ? "bg-[var(--brand)] text-white"
                  : "bg-[var(--surface-2)] text-[var(--ink-muted)]"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {filteredPlaces.length === 0 ? (
          <EmptyHint>
            Nessun posto salvato in questa categoria. Aggiungine uno sopra.
          </EmptyHint>
        ) : (
          <ul className="space-y-2">
            {filteredPlaces.map((p) => (
              <li
                key={p.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {p.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      <Badge tone="neutral">
                        {savedPlaceKindLabel(p.kind)}
                      </Badge>{" "}
                      {p.place.address || p.place.label}
                    </p>
                    {p.note ? (
                      <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                        {p.note}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label="Elimina posto"
                    className="rounded-lg p-1.5 text-[var(--ink-faint)] hover:bg-[var(--surface-2)] hover:text-red-600"
                    onClick={() => {
                      removeSavedPlace(p.id);
                      reloadPlaces();
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setOrigin(p.place)}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Partenza
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDestination(p.place)}
                  >
                    Arrivo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => addStop(p.place)}
                  >
                    + Tappa
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setTitle(p.label)}
                  >
                    Usa come titolo
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
