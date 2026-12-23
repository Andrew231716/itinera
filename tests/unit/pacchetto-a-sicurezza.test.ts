import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  guardApiRequest,
  resetRateLimitsForTests,
} from "@/lib/server/api-guard";
import {
  isOpenAiFallbackEnabled,
  openAiDailyLimit,
  resetOpenAiQuotaForTests,
  tryConsumeOpenAiQuota,
} from "@/lib/ai/openai-guard";
import { saveDestinationMessage } from "@/lib/storage/data-labels";
import { sanitizeSharedTrip } from "@/lib/storage/share-sanitize";
import { createEmptyTrip } from "@/lib/types/trip";
import { GET as healthGet } from "@/app/api/health/route";

describe("freno anti-abuso API", () => {
  beforeEach(() => resetRateLimitsForTests());

  it("consente fino al limite, poi blocca con attesa", () => {
    const now = 1_000_000;
    expect(checkRateLimit("a:1.2.3.4", 3, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit("a:1.2.3.4", 3, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit("a:1.2.3.4", 3, 60_000, now).allowed).toBe(true);
    const blocked = checkRateLimit("a:1.2.3.4", 3, 60_000, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
    // Altro indirizzo: non bloccato.
    expect(checkRateLimit("a:5.6.7.8", 3, 60_000, now).allowed).toBe(true);
    // Finestra scaduta: si riparte.
    expect(
      checkRateLimit("a:1.2.3.4", 3, 60_000, now + 60_001).allowed,
    ).toBe(true);
  });

  it("risponde 429 in italiano semplice con Retry-After", async () => {
    const request = () =>
      new Request("https://itinera.example/api/places/autocomplete?q=Mi", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      });
    expect(guardApiRequest(request(), { name: "t", limit: 1 })).toBeNull();
    const blocked = guardApiRequest(request(), { name: "t", limit: 1 });
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("Retry-After")).toBeTruthy();
    const body = await blocked!.json();
    expect(body.error).toContain("Troppe richieste");
    expect(body.error).toContain("Riprova tra");
  });

  it("blocca le richieste cross-site evidenti, non quelle dell'app", () => {
    const cross = new Request("https://itinera.example/api/routes/compute", {
      method: "POST",
      headers: { origin: "https://sito-cattivo.example" },
    });
    expect(guardApiRequest(cross, { name: "r", limit: 10 })?.status).toBe(
      403,
    );
    const same = new Request("https://itinera.example/api/routes/compute", {
      method: "POST",
      headers: {
        origin: "https://itinera.example",
        "x-forwarded-for": "1.2.3.4",
      },
    });
    expect(guardApiRequest(same, { name: "r", limit: 10 })).toBeNull();
    // Link condiviso: deve aprirsi da chiunque, niente blocco same-origin.
    const share = new Request("https://itinera.example/api/share/abc", {
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(
      guardApiRequest(share, {
        name: "s",
        limit: 10,
        sameOriginOnly: false,
      }),
    ).toBeNull();
  });
});

describe("fallback OpenAI spento di default", () => {
  beforeEach(() => resetOpenAiQuotaForTests());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("serve la variabile esplicita per accenderlo", () => {
    expect(isOpenAiFallbackEnabled({})).toBe(false);
    expect(isOpenAiFallbackEnabled({ OPENAI_API_KEY: "x" })).toBe(false);
    expect(
      isOpenAiFallbackEnabled({ OPENAI_FALLBACK_ENABLED: "0" }),
    ).toBe(false);
    expect(
      isOpenAiFallbackEnabled({ OPENAI_FALLBACK_ENABLED: "1" }),
    ).toBe(true);
    expect(
      isOpenAiFallbackEnabled({ OPENAI_FALLBACK_ENABLED: "true" }),
    ).toBe(true);
  });

  it("tetto giornaliero basso, con massimo", () => {
    expect(openAiDailyLimit({})).toBe(20);
    expect(openAiDailyLimit({ OPENAI_DAILY_LIMIT: "5" })).toBe(5);
    expect(openAiDailyLimit({ OPENAI_DAILY_LIMIT: "9999" })).toBe(100);
    expect(openAiDailyLimit({ OPENAI_DAILY_LIMIT: "abc" })).toBe(20);
  });

  it("la quota giornaliera si esaurisce", () => {
    vi.stubEnv("OPENAI_DAILY_LIMIT", "2");
    const day = new Date("2026-12-23T10:00:00Z");
    expect(tryConsumeOpenAiQuota(day)).toBe(true);
    expect(tryConsumeOpenAiQuota(day)).toBe(true);
    expect(tryConsumeOpenAiQuota(day)).toBe(false);
    // Giorno nuovo: riparte.
    expect(tryConsumeOpenAiQuota(new Date("2026-12-24T10:00:00Z"))).toBe(
      true,
    );
  });

  it("con solo chiave OpenAI e fallback spento non chiama nessun servizio a pagamento", async () => {
    vi.stubEnv("OPENAI_API_KEY", "chiave-di-prova");
    vi.stubEnv("OPENAI_FALLBACK_ENABLED", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_AI_API_KEY", "");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    vi.stubEnv("GOOGLE_ROUTES_API_KEY", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { parseNaturalLanguageRequest } = await import("@/lib/ai/assistant");
    const result = await parseNaturalLanguageRequest({
      utterance: "Portami a Como evitando i pedaggi",
      locale: "it",
    });
    expect(result.status).toBe("unavailable");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.limitations.join(" ")).toContain(
      "Nessun servizio a pagamento è stato usato",
    );
  });
});

describe("etichette dati veritiere", () => {
  it("il messaggio di salvataggio dice dove è finito il viaggio", () => {
    expect(saveDestinationMessage("local_only")).toContain(
      "solo su questo telefono",
    );
    expect(saveDestinationMessage("local_and_cloud")).toContain(
      "cloud senza account",
    );
    expect(saveDestinationMessage("local_cloud_pending")).toContain(
      "in attesa",
    );
    expect(saveDestinationMessage("local_cloud_error")).toContain(
      "solo su questo telefono",
    );
  });
});

describe("condivisione minimizzata", () => {
  it("note personali e costi non escono col link", () => {
    const trip = createEmptyTrip("Prova");
    trip.origin = {
      id: "a",
      label: "Rozzano",
      location: { lat: 45.38, lng: 9.15 },
      source: "manual",
    };
    trip.destination = {
      id: "b",
      label: "Como",
      location: { lat: 45.81, lng: 9.08 },
      source: "manual",
    };
    trip.stops = [
      {
        id: "s1",
        place: trip.destination,
        notes: "nota personale segreta",
      },
    ];
    trip.exclusions = [
      {
        id: "e1",
        kind: "city",
        label: "Milano",
        strength: "hard",
        radiusMeters: 1000,
        notes: "altra nota personale",
        createdAt: new Date().toISOString(),
      },
    ];
    trip.costs = { consumptionLitersPer100Km: 7, fuelPricePerLiter: 1.8 };

    const shared = sanitizeSharedTrip(trip);
    const serialized = JSON.stringify(shared);
    expect(serialized).not.toContain("nota personale");
    expect(shared.costs).toBeUndefined();
    expect(shared.origin?.label).toBe("Rozzano");
    expect(shared.stops[0].place.label).toBe("Como");
    // L'originale non viene toccato.
    expect(trip.stops[0].notes).toBe("nota personale segreta");
  });
});

describe("health pubblico senza dettagli", () => {
  it("da fuori risponde solo ok, dall'app mostra i servizi", async () => {
    const outside = await healthGet(
      new Request("https://itinera.example/api/health?probe=1"),
    );
    const outsideBody = await outside.json();
    expect(outsideBody).toEqual({ ok: true, probed: false });

    const inside = await healthGet(
      new Request("https://itinera.example/api/health", {
        headers: { "sec-fetch-site": "same-origin" },
      }),
    );
    const insideBody = await inside.json();
    expect(insideBody.readiness.services.length).toBeGreaterThan(0);
    const openAi = insideBody.readiness.services.find(
      (s: { id: string }) => s.id === "openai",
    );
    expect(openAi.message).toContain("Spento di default");
  });
});
