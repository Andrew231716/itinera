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
  GEMINI_ENABLE_API_URL,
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
  const hasAssistant = hasAnyAssistantKey();
  const hasSupabase = Boolean(getSupabaseConfig());

  const geminiStatus: ServiceReadiness["status"] = !hasGemini
    ? "optional"
    : hasDedicatedGemini
      ? "ready"
      : "partial";

  const geminiMessage = !hasGemini
    ? "Opzionale e gratuito. Con la chiave Maps server già impostata basta abilitare Generative Language API (nessuna nuova chiave)."
    : hasDedicatedGemini
      ? "Chiave Gemini dedicata presente. Preferito di default (tier gratuito)."
      : "Usa la stessa GOOGLE_MAPS_API_KEY. Se il probe Gemini dice «blocked»: aggiungi Generative Language API alle API restrictions della chiave server.";

  const services: ServiceReadiness[] = [
    {
      id: "google_server",
      label: "Google Places + Routes (server)",
      status: hasServerKey ? "ready" : "missing",
      message: hasServerKey
        ? "Chiave server presente. Routing e Places live disponibili."
        : "Manca GOOGLE_MAPS_API_KEY. Senza di essa Places/Routes restano in demo.",
      envVars: ["GOOGLE_MAPS_API_KEY"],
    },
    {
      id: "google_browser",
      label: "Google Maps JavaScript (browser)",
      status: hasBrowserKey ? "ready" : "missing",
      message: hasBrowserKey
        ? "Chiave browser presente. Mappa interattiva disponibile."
        : "Manca NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY. Verrà usata la mappa illustrativa.",
      envVars: ["NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY"],
    },
    {
      id: "gemini",
      label: "Assistente Gemini (gratuito)",
      status: geminiStatus,
      message: geminiMessage,
      envVars: hasDedicatedGemini
        ? ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY"]
        : ["GOOGLE_MAPS_API_KEY", "GEMINI_API_KEY"],
    },
    {
      id: "openai",
      label: "Assistente OpenAI (a pagamento)",
      status: hasOpenAi && isOpenAiFallbackEnabled() ? "ready" : "optional",
      message:
        hasOpenAi && isOpenAiFallbackEnabled()
          ? "Fallback a pagamento acceso (OPENAI_FALLBACK_ENABLED=1), con tetto giornaliero basso."
          : "Spento di default: l’assistente usa solo Gemini gratuito. Per accenderlo serve OPENAI_FALLBACK_ENABLED=1.",
      envVars: ["OPENAI_API_KEY", "OPENAI_FALLBACK_ENABLED"],
    },
    {
      id: "supabase",
      label: "Supabase (persistenza cloud)",
      status: hasSupabase ? "ready" : "optional",
      message: hasSupabase
        ? "Supabase configurato. Esegui la migration SQL se non già applicata."
        : "Opzionale. Senza di esso resta solo localStorage.",
      envVars: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    },
  ];

  const nextSteps: string[] = [];
  if (!hasServerKey) {
    nextSteps.push(
      "Crea una API key Google Cloud (Places API New + Routes API) e impostala in GOOGLE_MAPS_API_KEY.",
    );
  }
  if (!hasBrowserKey) {
    nextSteps.push(
      "Crea una API key browser con restrizione HTTP referrer e impostala in NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY.",
    );
  }
  if (hasServerKey && !hasDedicatedGemini) {
    nextSteps.push(
      `Assistente gratis senza nuova chiave: abilita Generative Language API → ${GEMINI_ENABLE_API_URL} — poi, se la chiave server ha «API restrictions», aggiungi Generative Language API all’elenco. Login Google nell’app NON serve e non sblocca Gemini da solo.`,
    );
  } else if (!hasAssistant) {
    nextSteps.push(
      "Per l’assistente: abilita Generative Language sul progetto Maps oppure imposta GEMINI_API_KEY / OPENAI_API_KEY.",
    );
  }
  if (!hasSupabase) {
    nextSteps.push(
      "Per cloud share/sync: crea progetto Supabase, applica supabase/migrations/001_itinera_trips.sql, imposta URL e anon key.",
    );
  }
  if (hasServerKey && hasBrowserKey) {
    nextSteps.push(
      "Riavvia `npm run dev` dopo aver salvato .env.local, poi testa un percorso reale (es. Milano → Roma).",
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
