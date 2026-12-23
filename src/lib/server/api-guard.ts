import { NextResponse } from "next/server";

/**
 * Freno anti-abuso per le API che consumano quote Google o costi IA.
 *
 * Limite onesto: i contatori vivono nella memoria della singola istanza
 * serverless. Su Vercel possono esistere più istanze in parallelo e i
 * contatori si azzerano a ogni nuovo avvio, quindi è una protezione
 * "best-effort": taglia i burst e l'abuso casuale da un singolo indirizzo,
 * ma non è un tetto assoluto. Il tetto vero resta la quota giornaliera
 * impostata in Google Cloud. Nessun servizio a pagamento aggiunto.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
};

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "sconosciuto";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  // Pulizia leggera: evita che la mappa cresca senza limite.
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(k);
    }
    if (buckets.size > MAX_BUCKETS) buckets.clear();
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      ),
      remaining: 0,
    };
  }
  existing.count += 1;
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: limit - existing.count,
  };
}

/** Solo per i test: azzera i contatori. */
export function resetRateLimitsForTests(): void {
  buckets.clear();
}

/**
 * La richiesta arriva davvero dalle pagine di Itinera?
 * - Origin presente e diverso dall'host della richiesta: no.
 * - Sec-Fetch-Site: cross-site: no.
 * - Nessun segnale (es. curl): non possiamo saperlo; lasciamo passare e
 *   ci affidiamo al rate-limit. Le pagine dell'app sono sempre same-origin
 *   (anche PWA e anteprime Vercel), quindi l'uso normale non si rompe.
 */
export function isCrossSiteRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

/** Richiesta same-origin certa (per i dettagli di Stato servizi). */
export function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "same-origin" || secFetchSite === "same-site") {
    return true;
  }
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export type ApiGuardOptions = {
  /** Nome del gruppo di limite, es. "places-autocomplete". */
  name: string;
  /** Richieste consentite per IP nella finestra. */
  limit: number;
  /** Finestra in millisecondi (default 1 minuto). */
  windowMs?: number;
  /** Blocca le richieste cross-site evidenti (default true). */
  sameOriginOnly?: boolean;
};

/**
 * Da chiamare all'inizio di ogni route protetta.
 * Restituisce la risposta di blocco, oppure null se si può proseguire.
 */
export function guardApiRequest(
  request: Request,
  options: ApiGuardOptions,
): NextResponse | null {
  if (options.sameOriginOnly !== false && isCrossSiteRequest(request)) {
    return NextResponse.json(
      {
        error: "Richiesta non consentita da questo sito.",
        code: "FORBIDDEN",
      },
      { status: 403 },
    );
  }
  const result = checkRateLimit(
    `${options.name}:${clientIp(request)}`,
    options.limit,
    options.windowMs ?? 60_000,
  );
  if (!result.allowed) {
    return NextResponse.json(
      {
        error: `Troppe richieste in poco tempo. Riprova tra ${result.retryAfterSeconds} secondi.`,
        code: "RATE_LIMITED",
        retryAfterSeconds: result.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(result.retryAfterSeconds) },
      },
    );
  }
  return null;
}
