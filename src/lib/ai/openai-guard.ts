/**
 * Protezione costi per il fallback OpenAI (a pagamento).
 *
 * Di default è SPENTO: l'assistente usa solo Gemini gratuito. Per
 * riattivarlo serve impostare esplicitamente OPENAI_FALLBACK_ENABLED=1
 * (oltre alla chiave). Anche da acceso, un tetto giornaliero basso limita
 * le chiamate: OPENAI_DAILY_LIMIT, default 20, massimo 100.
 *
 * Il contatore giornaliero vive in memoria dell'istanza serverless
 * (best-effort, come il rate-limit): è un freno in più, non una garanzia
 * assoluta. Il tetto vero resta il credito/limite sul conto OpenAI.
 */

export function isOpenAiFallbackEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const value = env.OPENAI_FALLBACK_ENABLED?.trim().toLowerCase();
  return value === "1" || value === "true";
}

export function openAiDailyLimit(
  env: Record<string, string | undefined> = process.env,
): number {
  const parsed = Number(env.OPENAI_DAILY_LIMIT);
  if (!Number.isFinite(parsed) || parsed <= 0) return 20;
  return Math.min(100, Math.floor(parsed));
}

let quotaDay = "";
let quotaUsed = 0;

/** Consuma una chiamata OpenAI di oggi; false se il tetto è raggiunto. */
export function tryConsumeOpenAiQuota(now: Date = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  if (day !== quotaDay) {
    quotaDay = day;
    quotaUsed = 0;
  }
  if (quotaUsed >= openAiDailyLimit()) return false;
  quotaUsed += 1;
  return true;
}

/** Solo per i test. */
export function resetOpenAiQuotaForTests(): void {
  quotaDay = "";
  quotaUsed = 0;
}
