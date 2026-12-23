"use client";

import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  Menu,
  MessageCircle,
  RefreshCw,
  Undo2,
  History,
  CircleParking,
  Fuel,
  Navigation,
  Route,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useTravelWorkspace } from "@/hooks/useTravelWorkspace";
import { useSyncState } from "@/hooks/useSyncState";
import { WorkspaceTools } from "@/components/trip/WorkspaceTools";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRouteCompute } from "@/hooks/useRouteCompute";
import { useNavigation } from "@/hooks/useNavigation";
import { useNavAlerts } from "@/hooks/useNavAlerts";
import { requestCompassPermission } from "@/hooks/useDeviceHeading";
import { useTripStore, type PanelTab } from "@/lib/store/trip-store";
import {
  formatDistance,
  formatDuration,
  formatRelativeIt,
} from "@/lib/utils/format";
import { Button, cn } from "@/components/ui/primitives";
import { saveDestinationMessage } from "@/lib/storage/data-labels";
import { TripForm } from "@/components/trip/TripForm";
import { AppearanceCard } from "@/components/trip/AppearanceCard";
import {
  SECTION_HOME_PANEL,
  sectionForPanel,
  type MainSection,
} from "@/lib/navigation-sections";
const GiroPanel = dynamic(
  () =>
    import("@/components/trip/GiroPanel").then((module) => module.GiroPanel),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const TravelRulesPanel = dynamic(
  () =>
    import("@/components/trip/TravelRulesPanel").then(
      (module) => module.TravelRulesPanel,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const ExclusionsPanel = dynamic(
  () =>
    import("@/components/trip/ExclusionsPanel").then(
      (module) => module.ExclusionsPanel,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const RouteSummary = dynamic(
  () =>
    import("@/components/trip/RouteSummary").then(
      (module) => module.RouteSummary,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const NaturalLanguageAssistant = dynamic(
  () =>
    import("@/components/trip/NaturalLanguageAssistant").then(
      (module) => module.NaturalLanguageAssistant,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const SetupPanel = dynamic(
  () =>
    import("@/components/trip/SetupPanel").then((module) => module.SetupPanel),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const SavedPanel = dynamic(
  () =>
    import("@/components/trip/SavedPanel").then((module) => module.SavedPanel),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const ParkingPanel = dynamic(
  () =>
    import("@/components/trip/ParkingPanel").then(
      (module) => module.ParkingPanel,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const FuelPanel = dynamic(
  () =>
    import("@/components/trip/FuelPanel").then((module) => module.FuelPanel),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
const NavigatorPanel = dynamic(
  () =>
    import("@/components/trip/NavigatorPanel").then(
      (module) => module.NavigatorPanel,
    ),
  {
    loading: () => (
      <p role="status" className="py-4 text-sm">
        Apertura sezione…
      </p>
    ),
  },
);
import { DrivingHud } from "@/components/trip/DrivingHud";
import { VoiceGoControl } from "@/components/trip/VoiceGoControl";
import { MapCanvas } from "@/components/map/MapCanvas";
import { StatusBanner } from "@/components/status/StatusBanner";

const MAIN_NAV: Array<{
  id: MainSection;
  label: string;
  icon: typeof Route;
}> = [
  { id: "viaggio", label: "Viaggio", icon: Route },
  { id: "naviga", label: "Naviga", icon: Navigation },
  { id: "salvati", label: "Salvati", icon: Bookmark },
  { id: "altro", label: "Altro", icon: Menu },
];

type AltroView = "regole" | "assistente" | "stato";

export function AppShell() {
  const workspace = useTravelWorkspace();
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Partial<Record<PanelTab, number>>>({});
  const mapElement = useMemo(() => <MapCanvas />, []);
  const sync = useSyncState();
  const canUndo = useTripStore((s) => s.canUndo);
  const undoTripChange = useTripStore((s) => s.undoTripChange);
  const routeNeedsUpdate = useTripStore((s) => s.routeNeedsUpdate);
  const [saveMessage, setSaveMessage] = useState("");
  const [altroOpen, setAltroOpen] = useState<AltroView | null>(null);
  const ignoreAltroEffect = useRef(false);
  const [visited, setVisited] = useState<PanelTab[]>(["itinerary"]);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isLandscapeMobile = useMediaQuery(
    "(max-width: 1023px) and (orientation: landscape)",
  );
  const activePanel = useTripStore((s) => s.activePanel);
  const setActivePanel = useTripStore((s) => s.setActivePanel);
  const mobilePanelOpen = useTripStore((s) => s.mobilePanelOpen);
  const setMobilePanelOpen = useTripStore((s) => s.setMobilePanelOpen);
  const routeMode = useTripStore((s) => s.routeMode);
  const setMapsConfig = useTripStore((s) => s.setMapsConfig);
  const persistTrip = useTripStore((s) => s.persistTrip);
  const refreshSavedTrips = useTripStore((s) => s.refreshSavedTrips);
  const refreshTripHistory = useTripStore((s) => s.refreshTripHistory);
  const loadTrip = useTripStore((s) => s.loadTrip);
  const loadHistoryEntry = useTripStore((s) => s.loadHistoryEntry);
  const savedTrips = useTripStore((s) => s.savedTrips);
  const tripHistory = useTripStore((s) => s.tripHistory);
  const trip = useTripStore((s) => s.trip);
  const routes = useTripStore((s) => s.routes);
  const navigation = useTripStore((s) => s.navigation);
  const startNavigation = useTripStore((s) => s.startNavigation);
  const { computeRoute } = useRouteCompute();
  useNavigation();
  useNavAlerts();
  const hasRoute = routes.length > 0;
  const driving =
    navigation.status === "navigating" ||
    navigation.status === "off_route" ||
    navigation.status === "starting" ||
    navigation.status === "arrived";

  useEffect(() => {
    fetch("/api/maps/config")
      .then((r) => r.json())
      .then((data) => {
        setMapsConfig(
          data.mapsMode === "live" ? "live" : "demo",
          data.browserKey ?? null,
          data.mapId ?? null,
        );
      })
      .catch(() => setMapsConfig("demo", null, null));
    void refreshSavedTrips();
    refreshTripHistory();
  }, [setMapsConfig, refreshSavedTrips, refreshTripHistory]);

  useEffect(() => {
    if (!saveMessage || saveMessage === "Salvataggio…") return;
    const timer = setTimeout(() => setSaveMessage(""), 9000);
    return () => clearTimeout(timer);
  }, [saveMessage]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tripId = params.get("trip");
    if (!tripId) return;
    void (async () => {
      await refreshSavedTrips();
      const found = useTripStore
        .getState()
        .savedTrips.find((t) => t.meta.id === tripId);
      if (found) loadTrip(found);
    })();
  }, [loadTrip, refreshSavedTrips]);

  useEffect(() => {
    setVisited((previous) =>
      previous.includes(activePanel) ? previous : [...previous, activePanel],
    );
  }, [activePanel]);
  useEffect(() => {
    if (routes.length > 0 || routeMode === "loading" || routeMode === "error") {
      setVisited((previous) =>
        previous.includes("summary") ? previous : [...previous, "summary"],
      );
    }
  }, [routes.length, routeMode]);
  const section = sectionForPanel(activePanel);
  function openPanel(tab: PanelTab) {
    setActivePanel(tab);
    setMobilePanelOpen(true);
  }
  function openSection(next: MainSection) {
    setMobilePanelOpen(true);
    if (next === "altro") {
      ignoreAltroEffect.current = true;
      setAltroOpen(null);
      setActivePanel("preferences");
      return;
    }
    setActivePanel(SECTION_HOME_PANEL[next]);
  }
  function toggleAltro(view: AltroView, panel: PanelTab) {
    if (altroOpen === view) {
      setAltroOpen(null);
      return;
    }
    setAltroOpen(view);
    setActivePanel(panel);
    setMobilePanelOpen(true);
  }
  useEffect(() => {
    if (ignoreAltroEffect.current) {
      ignoreAltroEffect.current = false;
      return;
    }
    if (activePanel === "preferences" || activePanel === "exclusions")
      setAltroOpen("regole");
    else if (activePanel === "assistant") setAltroOpen("assistente");
    else if (activePanel === "setup") setAltroOpen("stato");
  }, [activePanel]);
  useLayoutEffect(() => {
    if (scrollRef.current)
      scrollRef.current.scrollTop = scrollPositions.current[activePanel] ?? 0;
  }, [activePanel]);
  const panels = useMemo(
    () => ({
      itinerary: <TripForm />,
      giro: <GiroPanel />,
      preferences: <TravelRulesPanel />,
      exclusions: <ExclusionsPanel />,
      summary: <RouteSummary />,
      parking: <ParkingPanel />,
      fuel: <FuelPanel />,
      navigate: <NavigatorPanel />,
      assistant: <NaturalLanguageAssistant />,
      saved: (
        <>
          <WorkspaceTools />
          <SavedPanel />
        </>
      ),
      setup: <SetupPanel />,
    }),
    [],
  );
  const recentHistory = tripHistory.slice(0, 4);
  const sidePanel = isDesktop || isLandscapeMobile;

  const showSummaryInline =
    activePanel === "summary" ||
    (activePanel === "itinerary" &&
      (hasRoute || routeMode === "loading" || routeMode === "error"));
  function panelVisible(panel: PanelTab): boolean {
    if (panel === "summary") return showSummaryInline;
    if (
      panel === "preferences" ||
      panel === "exclusions" ||
      panel === "assistant" ||
      panel === "setup"
    )
      return false; // vivono in Altro, sotto la fisarmonica
    return panel === activePanel;
  }
  const giroSwitch = (
    <section className="workspace-card" aria-label="Giro con più tappe">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--ink)]">
            Giro con più tappe
          </h3>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Un giro che passa da più posti: Itinera li mette in ordine di
            strada per te.
          </p>
          {activePanel === "giro" ? (
            <p className="mt-2 text-sm font-medium text-[var(--brand-soft-ink)]">
              Attivo: aggiungi le tappe qui sotto, poi calcola il percorso.
            </p>
          ) : null}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={activePanel === "giro"}
          aria-label="Giro con più tappe"
          onClick={() =>
            openPanel(activePanel === "giro" ? "itinerary" : "giro")
          }
          className={cn(
            "relative mt-1 h-8 w-[52px] shrink-0 rounded-full transition-colors",
            activePanel === "giro"
              ? "bg-[var(--brand)]"
              : "bg-[var(--surface-3)]",
          )}
        >
          <span
            className={cn(
              "absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform",
              activePanel === "giro" && "translate-x-5",
            )}
          />
        </button>
      </div>
    </section>
  );
  const backToTrip = (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="mb-2"
      onClick={() => openPanel("itinerary")}
    >
      <ArrowLeft className="h-4 w-4" />
      Torna a Viaggio
    </Button>
  );
  function altroHeader(
    view: AltroView,
    panel: PanelTab,
    title: string,
    description: string,
    Icon: typeof SlidersHorizontal,
  ) {
    const open = altroOpen === view;
    return (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => toggleAltro(view, panel)}
        className="flex w-full items-center gap-3 py-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-soft-ink)]">
          <Icon size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold text-[var(--ink)]">
            {title}
          </span>
          <span className="block text-sm text-[var(--ink-muted)]">
            {description}
          </span>
        </span>
        <ChevronRight
          size={20}
          className={cn(
            "shrink-0 text-[var(--ink-muted)] transition-transform",
            open && "rotate-90",
          )}
        />
      </button>
    );
  }

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[var(--mist)]">
      <div
        className={cn(
          // z-0 traps floating map controls so they cannot sit above the trip panel (z-30).
          "absolute inset-0 z-0",
          sidePanel && !driving
            ? isDesktop
              ? "left-[min(420px,38vw)]"
              : mobilePanelOpen
                ? "left-[min(340px,46vw)]"
                : ""
            : "",
        )}
      >
        {mapElement}
        {!driving ? <StatusBanner /> : null}
        {driving ? <DrivingHud /> : null}
        {!driving ? <VoiceGoControl /> : null}
      </div>

      <aside
        className={cn(
          "absolute z-30 flex flex-col border-[var(--line)] bg-[var(--surface)]/95 shadow-[0_20px_60px_var(--shadow-panel)] backdrop-blur-xl transition-transform duration-300 ease-out",
          sidePanel
            ? cn(
                "top-0 left-0 h-full border-r",
                isDesktop ? "w-[min(420px,38vw)]" : "w-[min(340px,46vw)]",
                driving && "-translate-x-full pointer-events-none",
                isLandscapeMobile &&
                  !driving &&
                  !mobilePanelOpen &&
                  "-translate-x-[calc(100%-2.75rem)]",
              )
            : cn(
                // Barra in basso sempre visibile: il pannello si restringe
                // per mostrare più mappa, ma non sparisce mai sotto.
                "inset-x-0 bottom-0 mx-auto w-full max-w-[720px] rounded-t-3xl border-t transition-[height] duration-300",
                driving
                  ? "h-[82dvh] translate-y-full pointer-events-none"
                  : mobilePanelOpen
                    ? "h-[82dvh]"
                    : "h-[46dvh]",
              ),
        )}
      >
        {!sidePanel ? (
          <button
            type="button"
            className="flex w-full flex-col items-center pt-2 pb-1"
            onClick={() => setMobilePanelOpen(!mobilePanelOpen)}
            aria-label={mobilePanelOpen ? "Mostra più mappa" : "Espandi pannello"}
          >
            <span className="h-1 w-10 rounded-full bg-[var(--surface-3)]" />
          </button>
        ) : isLandscapeMobile ? (
          <button
            type="button"
            className="absolute top-1/2 right-0 z-10 flex h-16 w-2.5 -translate-y-1/2 translate-x-full items-center justify-center rounded-r-lg border border-l-0 border-[var(--line)] bg-[var(--surface)]"
            onClick={() => setMobilePanelOpen(!mobilePanelOpen)}
            aria-label={
              mobilePanelOpen ? "Comprimi pannello" : "Espandi pannello"
            }
          >
            <span className="h-8 w-1 rounded-full bg-[var(--surface-3)]" />
          </button>
        ) : null}

        <header
          className={cn(
            "shrink-0 border-b border-[var(--line)] px-4 pt-3 pb-3 lg:px-5 lg:pt-5",
            isLandscapeMobile && "px-3 pt-2 pb-2",
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[.8rem] font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
                Il tuo viaggio, in ordine
              </p>
              <h1
                className={cn(
                  "font-[family-name:var(--font-display)] leading-none tracking-tight text-[var(--ink)]",
                  isLandscapeMobile ? "text-xl" : "text-[1.75rem]",
                )}
              >
                Itinera
              </h1>
              {!isLandscapeMobile ? (
                <p className="mt-1 text-sm text-[var(--ink-muted)]">
                  Scegli da dove parti e dove vai. Il resto viene dopo.
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSaveMessage("Salvataggio…");
                  void persistTrip()
                    .then((destination) =>
                      setSaveMessage(saveDestinationMessage(destination)),
                    )
                    .catch(() =>
                      setSaveMessage(
                        "Salvataggio non riuscito. Esporta una copia di sicurezza da Salvati.",
                      ),
                    );
                }}
                title="Salva viaggio (prima su questo telefono)"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Salva
              </Button>
            </div>
          </div>

          <div
            className="flex items-center justify-between gap-2 pt-2 text-xs text-[var(--ink-muted)]"
            role="status"
          >
            <span>
              {saveMessage
                ? saveMessage
                : workspace.offline
                  ? "Offline · dati solo su questo telefono"
                  : sync.running
                    ? "Aggiornamento cloud senza account…"
                    : sync.pending
                      ? `${sync.pending} ${sync.pending === 1 ? "modifica" : "modifiche"} in attesa del cloud senza account`
                      : ""}
            </span>
            {canUndo && (
              <button
                type="button"
                className="inline-flex min-h-9 items-center gap-1 text-[var(--brand)]"
                onClick={undoTripChange}
              >
                <Undo2 size={15} />
                Annulla
              </button>
            )}
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={(event) => {
            scrollPositions.current[activePanel] =
              event.currentTarget.scrollTop;
          }}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-8 lg:px-5"
        >
          {activePanel === "saved" && (
            <p className="mb-3 text-sm text-[var(--ink-muted)]" role="status">
              {workspace.offlineReady
                ? "App pronta ad aprirsi senza rete. Scarica da Viaggio le indicazioni dei percorsi da portare con te."
                : "Preparazione dell’app per l’apertura senza rete…"}
            </p>
          )}
          {workspace.storageError && (
            <p role="alert" className="workspace-card mb-3 text-sm">
              {workspace.storageError}
            </p>
          )}
          {routeNeedsUpdate && (
            <p role="status" className="workspace-card mb-3 text-sm">
              Il viaggio è cambiato. Calcola il percorso aggiornato prima di
              avviare la guida.
            </p>
          )}
          {workspace.resume &&
            activePanel === "itinerary" &&
            !trip.origin &&
            !trip.destination && (
              <div className="resume-card">
                <p className="text-xs font-semibold uppercase tracking-wide">
                  Riprendi il tuo viaggio
                </p>
                <h2 className="text-lg font-semibold">
                  {workspace.resume.title}
                </h2>
                <p className="text-sm">
                  {workspace.resume.trip.origin?.label ??
                    "Partenza da scegliere"}{" "}
                  →{" "}
                  {workspace.resume.trip.destination?.label ??
                    "Arrivo da scegliere"}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    onClick={() => {
                      useTripStore
                        .getState()
                        .loadOfflinePack(workspace.resume!);
                      workspace.dismissResume();
                    }}
                  >
                    Riprendi
                  </Button>
                  <Button variant="ghost" onClick={workspace.dismissResume}>
                    Nuovo viaggio
                  </Button>
                </div>
              </div>
            )}
          <div hidden={section === "altro"}>
            {visited
              .filter(
                (panel) =>
                  !(
                    panel === "preferences" ||
                    panel === "exclusions" ||
                    panel === "assistant" ||
                    panel === "setup"
                  ),
              )
              .map((panel) => (
                <div key={panel}>
                  {panel === "giro" &&
                  (activePanel === "itinerary" || activePanel === "giro")
                    ? giroSwitch
                    : null}
                  {(panel === "parking" || panel === "fuel") &&
                  activePanel === panel
                    ? backToTrip
                    : null}
                  <div
                    hidden={!panelVisible(panel)}
                    data-panel={panel}
                    id={panel === "summary" ? "scelta-strada" : undefined}
                  >
                    {panels[panel]}
                  </div>
                  {panel === "summary" &&
                  activePanel === "itinerary" &&
                  hasRoute ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-[52px]"
                        onClick={() => openPanel("parking")}
                      >
                        <CircleParking className="h-4 w-4" />
                        Parcheggi all’arrivo
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-[52px]"
                        onClick={() => openPanel("fuel")}
                      >
                        <Fuel className="h-4 w-4" />
                        Benzinai in strada
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            {activePanel === "itinerary" &&
            !visited.includes("giro") ? (
              <>{giroSwitch}</>
            ) : null}
            {activePanel === "summary" ? backToTrip : null}
          </div>

          <div hidden={section !== "altro"}>
            <h2 className="text-[28px] font-semibold tracking-tight text-[var(--ink)]">
              Altro
            </h2>
            <p className="mb-3 text-[15px] text-[var(--ink-muted)]">
              Le cose che usi ogni tanto, tutte in un posto solo.
            </p>
            <AppearanceCard />
            <section
              className="workspace-card divide-y divide-[var(--line)]"
              aria-label="Altre sezioni"
            >
              <div>
                {altroHeader(
                  "regole",
                  "preferences",
                  "Regole ed esclusioni",
                  "Strade da evitare e zone da non attraversare",
                  SlidersHorizontal,
                )}
                <div hidden={altroOpen !== "regole"}>
                  {visited.includes("preferences") ? (
                    <div data-panel="preferences">{panels.preferences}</div>
                  ) : null}
                  {visited.includes("exclusions") || altroOpen === "regole" ? (
                    <div data-panel="exclusions" className="mt-4">
                      {panels.exclusions}
                    </div>
                  ) : null}
                </div>
              </div>
              <div>
                {altroHeader(
                  "assistente",
                  "assistant",
                  "Assistente",
                  "Chiedi in parole semplici, ti risponde lui",
                  MessageCircle,
                )}
                <div hidden={altroOpen !== "assistente"}>
                  {visited.includes("assistant") ? (
                    <div data-panel="assistant">{panels.assistant}</div>
                  ) : null}
                </div>
              </div>
              <div>
                {altroHeader(
                  "stato",
                  "setup",
                  "Stato dei servizi",
                  "Se mappa, percorsi e assistente funzionano",
                  RefreshCw,
                )}
                <div hidden={altroOpen !== "stato"}>
                  {visited.includes("setup") ? (
                    <div data-panel="setup">{panels.setup}</div>
                  ) : null}
                </div>
              </div>
            </section>
            <p className="flex items-center gap-2 px-1 text-sm text-[var(--ink-muted)]">
              <Sparkles size={16} />
              Da 11 sezioni a 4 voci in basso. Le funzioni restano tutte.
            </p>
          </div>

          {recentHistory.length > 0 && activePanel === "itinerary" ? (
            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                <History className="h-3 w-3" />
                Cronologia recente
              </p>
              <div className="space-y-1.5">
                {recentHistory.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={cn(
                      "w-full rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--surface-2)]",
                      entry.trip.meta.id === trip.meta.id &&
                        "bg-[var(--brand-soft)]/50",
                    )}
                    onClick={() => loadHistoryEntry(entry)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink)]">
                        {entry.trip.origin?.label ?? "?"} →{" "}
                        {entry.trip.destination?.label ?? "?"}
                      </span>
                      <span className="shrink-0 text-[10px] text-[var(--ink-faint)]">
                        {formatRelativeIt(entry.computedAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--ink-muted)]">
                      {entry.routeSummary?.distanceMeters != null
                        ? formatDistance(entry.routeSummary.distanceMeters)
                        : entry.trip.meta.title}
                      {entry.routeSummary?.durationSeconds != null
                        ? ` · ${formatDuration(entry.routeSummary.durationSeconds)}`
                        : ""}
                    </span>
                  </button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-2"
                onClick={() => setActivePanel("saved")}
              >
                Apri cronologia
              </Button>
            </div>
          ) : savedTrips.length > 0 && activePanel === "itinerary" ? (
            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Viaggi salvati
              </p>
              <div className="space-y-1.5">
                {savedTrips.slice(0, 3).map((t) => (
                  <button
                    key={t.meta.id}
                    type="button"
                    className={cn(
                      "w-full rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--surface-2)]",
                      t.meta.id === trip.meta.id && "bg-[var(--brand-soft)]/50",
                    )}
                    onClick={() => loadTrip(t)}
                  >
                    <span className="font-medium text-[var(--ink)]">
                      {t.meta.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--ink-muted)]">
                      {t.origin?.label ?? "?"} → {t.destination?.label ?? "?"}
                    </span>
                  </button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-2"
                onClick={() => setActivePanel("saved")}
              >
                Apri Salvati
              </Button>
            </div>
          ) : null}
        </div>

        {!driving ? (
          <footer className="shrink-0 border-t border-[var(--line)] bg-[var(--surface)] px-3 pt-2 lg:px-4">
            {section === "viaggio" ? (
              hasRoute ? (
                <div className="mb-2 flex flex-col gap-2">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    onClick={() => {
                      void requestCompassPermission().finally(() => {
                        startNavigation();
                      });
                    }}
                  >
                    <Navigation className="h-5 w-5" />
                    Avvia la navigazione
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[50px] w-full"
                    disabled={
                      workspace.offline ||
                      routeMode === "loading" ||
                      !trip.origin ||
                      !trip.destination
                    }
                    onClick={() => {
                      void computeRoute();
                      openPanel("itinerary");
                      window.setTimeout(() => {
                        document
                          .getElementById("scelta-strada")
                          ?.scrollIntoView({ behavior: "smooth" });
                      }, 350);
                    }}
                  >
                    <Route className="h-4 w-4" />
                    {routeMode === "loading"
                      ? "Calcolo…"
                      : workspace.offline
                        ? "Ricalcolo disponibile con Internet"
                        : "Ricalcola percorso"}
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="mb-2 w-full"
                  disabled={
                    workspace.offline ||
                    routeMode === "loading" ||
                    !trip.origin ||
                    !trip.destination
                  }
                  onClick={() => {
                    void computeRoute();
                    openPanel("itinerary");
                    window.setTimeout(() => {
                      document
                        .getElementById("scelta-strada")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }, 350);
                  }}
                >
                  <Route className="h-5 w-5" />
                  {routeMode === "loading" ? "Calcolo…" : "Calcola percorso"}
                </Button>
              )
            ) : null}
            <nav className="bottom-nav" aria-label="Sezioni principali">
              {MAIN_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={section === item.id ? "page" : undefined}
                  onClick={() => openSection(item.id)}
                >
                  <item.icon size={25} />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </footer>
        ) : null}
      </aside>
    </div>
  );
}
