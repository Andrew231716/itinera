# Itinera — Intelligent Route Planner

Pianificatore di viaggi con tappe multiple, preferenze stradali, esclusioni geografiche,
condivisione Google Maps, persistenza locale/Supabase e assistente in linguaggio naturale.

## Installazione e avvio

```bash
npm install
cp .env.example .env.local
# Compila le variabili necessarie
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000).

```bash
npm run build
npm run lint
npm test
```

`npm run build` esegue `next build` (Webpack/production default). Turbopack è solo su `npm run dev`.

## Deploy (Supabase + Vercel)

Guida passo-passo in italiano: **[DEPLOY_VERCEL.md](./DEPLOY_VERCEL.md)**  
Checklist breve: `GO_LIVE.txt` · template env: `.env.example`

## Variabili d'ambiente

| Variabile | Ambito | Scopo |
|-----------|--------|--------|
| `GOOGLE_MAPS_API_KEY` | server | Places + Routes (segreta) |
| `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` | browser | Maps JavaScript API (restringi per HTTP referrer) |
| `GEMINI_API_KEY` | server | Assistente NL gratuito (preferito) |
| `GEMINI_MODEL` | server | Default `gemini-3.6-flash` |
| `OPENAI_API_KEY` | server | Assistente NL (fallback a pagamento, spento di default) |
| `OPENAI_FALLBACK_ENABLED` | server | `1` per accendere il fallback OpenAI (default spento) |
| `OPENAI_DAILY_LIMIT` | server | Tetto chiamate OpenAI/giorno se acceso (default 20, max 100) |
| `OPENAI_MODEL` | server | Default `gpt-4o-mini` |
| `AI_PROVIDER` | server | `auto` (default) \| `gemini` \| `openai` |
| `NEXT_PUBLIC_SUPABASE_URL` | client/server | Persistenza cloud |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client/server | Chiave anon (con RLS) |
| `ROUTING_ENGINE` | server | `google_routes` (default) |
| `OPENROUTESERVICE_API_KEY` | server | Adapter predisposto, non completo |

**Mai** esporre service role o chiavi server nel frontend.

## Configurazione Google Maps

1. Crea un progetto Google Cloud con billing.
2. Abilita Maps JavaScript API, Places API (New), Routes API.
3. Crea una chiave **server** (IP / nessuna restrizione browser) → `GOOGLE_MAPS_API_KEY`.
4. Crea una chiave **browser** con restrizione referrer → `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`.
5. Senza chiavi l’app resta in **modalità demo** e non inventa percorsi.

## Configurazione Supabase

1. Crea un progetto Supabase.
2. Esegui lo SQL in `supabase/migrations/001_itinera_trips.sql`.
3. Imposta URL e anon key in `.env.local`.
4. Per utenti autenticati: le policy RLS proteggono i viaggi per `owner_id`.
5. Condivisione pubblica: RPC `get_shared_trip(token)` (sola lettura, revocabile, scadenza opzionale).
6. Senza Supabase: funziona comunque il repository **locale** (`localStorage`).

## Configurazione assistente IA

1. **Senza nuova chiave (consigliato):** con `GOOGLE_MAPS_API_KEY` già impostata, abilita [Generative Language API](https://console.developers.google.com/apis/api/generativelanguage.googleapis.com/overview?project=itinera-509522) sul progetto Maps. Se la chiave ha API restrictions, aggiungi quella API all’elenco. Login Google nell’app **non** sblocca Gemini da solo.
2. **Opzionale dedicato:** `GEMINI_API_KEY` da [AI Studio](https://aistudio.google.com/apikey).
3. **Fallback a pagamento spento di default:** la sola `OPENAI_API_KEY` non basta; per accenderlo serve `OPENAI_FALLBACK_ENABLED=1`, con tetto giornaliero `OPENAI_DAILY_LIMIT` (default 20).
4. Di default l'assistente usa solo Gemini gratuito; se Gemini fallisce mostra un messaggio semplice, senza costi a sorpresa.
5. `/api/assistant/parse` usa output strutturato JSON; le località solo via Places; conferma UI prima dello store.

## Modalità demo

Attiva quando mancano le chiavi Google. Mostra:

- Badge “Modalità demo”
- Suggerimenti località curati (IT)
- Mappa illustrativa
- `routes: []` con limitations esplicite (nessun path inventato)

## Architettura

```
src/app/api/          Places, Routes, Maps config, Assistant, Share
src/components/       UI mappa, pannelli, stati
src/lib/google/       Clients + Maps links
src/lib/michelin/     Pedaggi ViaMichelin (BFF GraphQL)
src/lib/routing/      Preferenze, vincoli, engines (Google + ORS adapter)
src/lib/storage/      Local + Supabase + Hybrid
src/lib/ai/           Parser NL (Gemini gratuito + OpenAI fallback)
supabase/migrations/  Schema SQL + RLS
tests/unit/           Vitest + mock (nessun servizio a pagamento)
```

## Preferenze ed esclusioni

- **Soft / preferenziali:** tolls, highways, ferries (flag Google non garantiti), scenic/tunnel non supportati, maxExtraMinutes in post-filtro.
- **Hard:** esclusioni custom verificate sul polyline densificato. Un percorso è “conforme” solo se non ci sono violazioni hard e non restano vincoli hard non verificabili.
- Ogni preferenza espone uno stato: motore / preferenziale / post-verifica / non supportata / non verificabile.

## Motori di routing

| Motore | Stato | Avoid areas native |
|--------|-------|--------------------|
| Google Routes | Operativo con chiave | No (post-check) |
| OpenRouteService | Adapter predisposto | Sì (non attivo end-to-end) |

Valutazione sintetica: ORS adatto a `avoid_polygons`; GraphHopper forte su custom model (licenza commerciale); OSRM ottimo self-host ma avoid-area limitato senza profili custom.

## Tabella funzionalità

| Funzionalità | Stato |
|--------------|--------|
| UI + tappe + DnD + mappa | Operativa |
| Posizione attuale (GPS) | Operativa (permesso browser + HTTPS) |
| Places / Routes live | Richiede config Google |
| Places / Routes demo | Operativa senza chiavi |
| Preferenze + stati | Operativa |
| Esclusioni + verifica geometrica | Operativa |
| Condivisione Google Maps + segmenti | Operativa |
| Pedaggi Google Routes + ViaMichelin | Operativa (stime indipendenti) |
| Cronologia viaggi (auto locale) | Operativa |
| Monitora traffico sul percorso | Operativa (ritardo live vs statico Google) |
| Apri Maps sul percorso Itinera scelto | Operativa (waypoints geometria) |
| Share nativo / link pubblico locale | Operativa |
| Share cloud Supabase | Richiede config + migration |
| Persistenza locale | Operativa |
| Persistenza Supabase hybrid | Richiede config |
| Assistente NL + conferma | Gemini gratuito; OpenAI solo se acceso esplicitamente |
| Motore ORS completo | Non implementato (solo adapter) |
| Auth completa multi-utente UI | Non implementata (RLS predisposta) |

## Limiti API noti

- Max ~25 intermediate waypoints per richiesta Google Routes.
- Link Maps: max pratico 8 waypoint; oltre → segmentazione esplicita (nessuna tappa eliminata in silenzio).
- Esclusioni custom non trasferibili a Google Maps URL.
- Preferenze Google non sono garanzie assolute.

## Test

```bash
npm test
```

I test usano solo mock/locali: geometria, vincoli, maps links, schema assistant, repository locale. Non chiamano API a pagamento.

La CI GitHub (`.github/workflows/ci.yml`) esegue lint, test e build a ogni
pull request, con variabili fittizie (nessun segreto), più un audit
dipendenze non bloccante.

## Sicurezza e costi API

- Le API che consumano quote Google o costi IA hanno un freno anti-abuso
  per indirizzo IP e bloccano le richieste cross-site evidenti
  (`src/lib/server/api-guard.ts`). È una protezione best-effort in memoria
  serverless: il tetto vero resta la quota giornaliera in Google Cloud.
- `/api/health` mostra i dettagli dei servizi solo all'app stessa
  (Stato servizi); da fuori risponde solo `ok`.
- I link di condivisione scadono e si possono annullare; note personali
  e costi non escono mai col link.

## Deployment

Build: `npm run build` poi `npm start`.  
Configura le env sul host. Non committare `.env.local`.

## Brand

Itinera · teal `#2C5F7C` · accent `#D4A017` · mist · Fraunces + Manrope.
