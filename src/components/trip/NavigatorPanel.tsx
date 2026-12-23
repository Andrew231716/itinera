"use client";

import {
  Compass,
  MapPin,
  Navigation,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTripStore } from "@/lib/store/trip-store";
import { useNavRecalculate } from "@/hooks/useNavRecalculate";
import { formatDistance, formatDuration } from "@/lib/utils/format";
import {
  Badge,
  Button,
  EmptyHint,
  SectionTitle,
} from "@/components/ui/primitives";
import { PanelResetButton } from "@/components/ui/PanelResetButton";
import { requestCompassPermission } from "@/hooks/useDeviceHeading";
import { SiriGuide } from "@/components/trip/SiriGuide";

/** Setup / idle view for the Naviga tab. Active driving UI is DrivingHud. */
export function NavigatorPanel() {
  const trip = useTripStore((s) => s.trip);
  const routes = useTripStore((s) => s.routes);
  const navigation = useTripStore((s) => s.navigation);
  const startNavigation = useTripStore((s) => s.startNavigation);
  const stopNavigation = useTripStore((s) => s.stopNavigation);
  const setNavigationVoice = useTripStore((s) => s.setNavigationVoice);
  const setNavigationFollowMap = useTripStore((s) => s.setNavigationFollowMap);
  const { recalculateFromHere, busy: recalcBusy } = useNavRecalculate();

  const selected =
    routes.find((r) => r.id === trip.selectedRouteId) ?? routes[0] ?? null;
  const active =
    navigation.status === "navigating" ||
    navigation.status === "off_route" ||
    navigation.status === "starting" ||
    navigation.status === "arrived";

  const progress = navigation.progress;
  const next = progress?.nextManeuver;

  return (
    <div className="space-y-4">
      <SectionTitle
        title="Naviga"
        subtitle="Indicazioni grandi, una alla volta, sul percorso scelto"
        action={
          <PanelResetButton
            disabled={!active}
            onClick={stopNavigation}
            label="Azzera"
          />
        }
      />

      {!selected ? (
        <EmptyHint>
          Calcola prima un percorso in Viaggio, poi avvia la navigazione qui.
        </EmptyHint>
      ) : (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink-muted)]">
          Percorso:{" "}
          <span className="font-medium text-[var(--ink)]">{selected.label}</span>
          {" · "}
          {formatDistance(selected.distanceMeters)} ·{" "}
          {formatDuration(selected.durationSeconds)}
          {selected.isConformant === false ? (
            <span className="mt-1 block text-amber-800">
              Attenzione: questo percorso non rispetta tutte le zone da evitare obbligatorie.
            </span>
          ) : selected.isConformant ? (
            <span className="mt-1 block text-emerald-800">
              Conforme alle esclusioni verificate.
            </span>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!active ? (
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled={!selected}
            onClick={() => {
              void requestCompassPermission().finally(() => {
                startNavigation();
              });
            }}
          >
            <Navigation className="h-4 w-4" />
            Avvia la navigazione
          </Button>
        ) : (
          <Button type="button" size="lg" variant="danger" className="w-full border-2 border-[var(--danger)]" onClick={() => stopNavigation()}>
            <X className="h-4 w-4" />
            Termina
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setNavigationVoice(!navigation.voiceEnabled)}
        >
          {navigation.voiceEnabled ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          {navigation.voiceEnabled ? "Voce attiva" : "Voce spenta"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setNavigationFollowMap(!navigation.followMap)}
        >
          <Compass className="h-3.5 w-3.5" />
          {navigation.followMap ? "Segui mappa" : "Mappa libera"}
        </Button>
      </div>

      {navigation.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {navigation.error}
        </div>
      ) : null}

      {navigation.status === "starting" ? (
        <EmptyHint>Attendo posizione GPS…</EmptyHint>
      ) : null}

      {navigation.status === "arrived" ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-950">
          Sei arrivato.
        </div>
      ) : null}

      {navigation.status === "off_route" ? (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p>
            Fuori strada (
            {progress
              ? formatDistance(progress.crossTrackMeters)
              : "—"}{" "}
            dalla strada scelta).
          </p>
          <Button
            type="button"
            size="sm"
            disabled={recalcBusy || !navigation.position}
            onClick={() => void recalculateFromHere()}
          >
            {recalcBusy
              ? "Ricalcolo…"
              : "Ricalcola da qui"}
          </Button>
        </div>
      ) : null}

      {active && next ? (
        <div className="space-y-3 rounded-[20px] bg-[var(--brand)] p-5 text-[var(--brand-ink)]">
          <div className="flex items-center justify-between gap-2">
            <Badge tone="brand">Prossima manovra</Badge>
            <span className="text-[15px] font-semibold">
              Tra {formatDistance(progress?.metersToNextManeuver ?? 0)}
            </span>
          </div>
          <p className="text-[25px] font-bold leading-snug">
            {next.instruction}
          </p>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div>
              Da fare:{" "}
              <span className="block text-[19px] font-bold">
                {formatDistance(progress?.remainingMeters ?? 0)}
              </span>
            </div>
            <div>
              Manca:{" "}
              <span className="block text-[19px] font-bold">
                {formatDuration(progress?.remainingSeconds ?? 0)}
              </span>
            </div>
            <div className="col-span-2 flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              GPS{" "}
              {navigation.accuracyMeters != null
                ? `±${Math.round(navigation.accuracyMeters)} m`
                : "…"}
              {navigation.speedMps != null && navigation.speedMps > 0.5
                ? ` · ${Math.round(navigation.speedMps * 3.6)} km/h`
                : ""}
            </div>
          </div>
        </div>
      ) : null}

      {active && navigation.status !== "arrived" ? (
        <div className="flex flex-wrap gap-2 text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
            <Sun className="h-3 w-3" />
            {navigation.wakeLockMode === "wake-lock"
              ? "Schermo acceso"
              : navigation.wakeLockMode === "audio-fallback"
                ? "Schermo acceso con audio"
                : navigation.wakeLockMode === "unsupported"
                  ? "Schermo sempre acceso non disponibile"
                  : "Schermo acceso…"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
            <Smartphone className="h-3 w-3" />
            {navigation.platform === "capacitor"
              ? "App sul telefono"
              : "App web"}
          </span>
        </div>
      ) : null}

      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[11px] leading-relaxed text-[var(--ink-muted)]">
Guida sulla strada scelta, con limite di velocità e segnalazioni
        lungo il percorso. Lo schermo resta acceso mentre guidi.
      </div>

      {!active ? (
        <div className="border-t border-[var(--line)] pt-4">
          <SiriGuide compact />
        </div>
      ) : null}
    </div>
  );
}
