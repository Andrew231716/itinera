import {
  getBrowserGoogleMapsKey,
  getBrowserGoogleMapsMapId,
  getGeminiKey,
  getGeminiKeySource,
  getOpenAiKey,
  getServerGoogleMapsKey,
  getSupabaseConfig,
  hasAnyAssistantKey,
  resolveMapsMode,
  resolveRoutingMode,
} from "@/lib/config/env";
import { isOpenAiFallbackEnabled } from "@/lib/ai/openai-guard";

export type ServiceReadiness = {
  id: string;
  label: string;
  status: "ready" | "missing" | "partial" | "optional";
  message: string;
  envVars: string[];
};

export function getLiveReadiness(): {
  isLiveCapable: boolean;
  mapsMode: "live" | "demo";
  routingMode: "live" | "demo";
  services: ServiceReadiness[];
  nextSteps: string[];
} {
  const hasServerKey = Boolean(getServerGoogleMapsKey());
  const hasBrowserKey = Boolean(getBrowserGoogleMapsKey());
  const hasOpenAi = Boolean(getOpenAiKey());
  const geminiSource = getGeminiKeySource();
  const hasGemini = Boolean(getGeminiKey());
  const hasDedicatedGemini =
    geminiSource === "gemini" || geminiSource === "google_ai";
  const hasSupabase = Boolean(getSupabaseConfig());

  const geminiStatus: ServiceReadiness["status"] = !hasGemini
    ? "optional"
    : hasDedicatedGemini
      ? "ready"
      : "partial";

  const geminiMessage = !hasGemini
    ? "Facoltativo e gratuito: risponde alle domande in parole semplici."
    : "Gratuito: risponde alle domande in parole semplici.";

  const services: ServiceReadiness[] = [
    {
      id: "google_server",
      label: "Calcolo dei percorsi",
      status: hasServerKey ? "ready" : "missing",
      message: hasServerKey
        ? "Cerca i luoghi e calcola le strade con il traffico di adesso."
        : "Senza questo servizio i percorsi veri non si calcolano.",
      envVars: ["GOOGLE_MAPS_API_KEY"],
    },
    {
      id: "google_browser",
      label: "Mappa",
      status: hasBrowserKey ? "ready" : "missing",
      message: hasBrowserKey
        ? "La mappa si carica e si muove con le dita."
        : "La mappa vera non è attiva: vedi solo uno schema.",
      envVars: ["NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY"],
    },
    {
      id: "gemini",
      label: "Assistente",
      status: geminiStatus,
      message: geminiMessage,
      envVars: hasDedicatedGemini
        ? ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY"]
        : ["GOOGLE_MAPS_API_KEY", "GEMINI_API_KEY"],
    },
    {
      id: "openai",
      label: "Assistente a pagamento",
      status: hasOpenAi && isOpenAiFallbackEnabled() ? "ready" : "optional",
      message:
        hasOpenAi && isOpenAiFallbackEnabled()
          ? "Acceso, con un tetto giornaliero basso per non spendere troppo."
          : "Spento di default: l’assistente usa solo quello gratuito. Nessun costo a sorpresa.",
      envVars: ["OPENAI_API_KEY", "OPENAI_FALLBACK_ENABLED"],
    },
    {
      id: "supabase",
      label: "Cloud senza account",
      status: hasSupabase ? "ready" : "optional",
      message: hasSupabase
        ? "Copia dei viaggi sul cloud, legata a questo telefono."
        : "Non attivo: i dati restano solo su questo telefono.",
      envVars: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    },
  ];

  const nextSteps: string[] = [];
  if (!hasServerKey || !hasBrowserKey) {
    nextSteps.push(
      "Mappa o calcolo percorsi non attivi: in Stato dei servizi vedi cosa manca.",
    );
  }

  return {
    isLiveCapable: hasServerKey && hasBrowserKey,
    mapsMode: resolveMapsMode(),
    routingMode: resolveRoutingMode(),
    services,
    nextSteps,
  };
}

export function getPublicConfigPayload() {
  // Payload pubblico: solo ciò che serve all'app per disegnare mappa e
  // funzioni. Niente nomi di variabili, passi di configurazione o dettagli
  // sui servizi: quelli li mostra Stato servizi tramite /api/health
  // (solo richieste same-origin).
  const readiness = getLiveReadiness();
  const browserKey = getBrowserGoogleMapsKey() ?? null;
  const mapId = getBrowserGoogleMapsMapId() ?? null;
  const hasServerKey = Boolean(getServerGoogleMapsKey());

  return {
    mapsMode: readiness.mapsMode,
    routingMode: readiness.routingMode,
    browserKey,
    mapId,
    isLiveCapable: readiness.isLiveCapable,
    features: {
      places: hasServerKey || readiness.mapsMode === "demo",
      routing: hasServerKey || readiness.routingMode === "demo",
      mapDisplay: Boolean(browserKey),
      supabase: Boolean(getSupabaseConfig()),
      openai: Boolean(getOpenAiKey()) && isOpenAiFallbackEnabled(),
      gemini: Boolean(getGeminiKey()),
      assistant: hasAnyAssistantKey(),
    },
  };
}
