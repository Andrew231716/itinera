# Itinera — Percorsi e tappe

Pianificatore e navigatore stradale: percorso con tappe, preferenze ed
esclusioni, parcheggi e benzinai, viaggi salvati con copia di sicurezza,
condivisione con scadenza e assistente in linguaggio naturale.

Produzione: https://itinera-psi.vercel.app

## Come è fatta l'app (stato reale)

Quattro voci in basso: **Viaggio** (mappa, partenza/arrivo, giro con più
tappe, alternative con tempo/km/pedaggi, parcheggi e benzinai dopo il
calcolo, riepilogo e condivisione), **Naviga** (manovre grandi, segnalazioni),
**Salvati** (copia di sicurezza in evidenza, «Dove sono i tuoi dati»:
Solo questo telefono / Cloud senza account, viaggi e posti preferiti) e
**Altro** (Aspetto Chiaro/Scuro/Automatico, Regole ed esclusioni insieme,
Assistente, Stato dei servizi). Mappa, ricerca luogo e calcolo percorso
sono live con le chiavi Google configurate; senza chiavi l'app resta in
modalità demo dichiarata e non inventa percorsi.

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
| `GOOGLE_MAPS_API_KEY` | server | Places + Routes + Geocoding (segreta) |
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
2. Abilita Maps JavaScript API, Places API (New), Routes API e Geocoding API.
3. Crea una chiave **server** dedicata (`itinera-server`), limitata a
   Places, Routes e Geocoding → `GOOGLE_MAPS_API_KEY`. Niente restrizione
   IP: il backend serverless non ha IP fissi; la protezione è il freno
   anti-abuso dell'app più le quote giornaliere.
4. Crea una chiave **browser** dedicata (`itinera-browser`), solo Maps
   JavaScript API e con restrizione referrer ai domini dell'app
   (produzione, alias Vercel, localhost) →
   `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`.
5. Quote giornaliere prudenti consigliate (già applicate in produzione):
   Maps JavaScript 300 caricamenti/giorno, Places/Routes/Geocoding
   150 richieste/giorno. Budget Google Cloud con avvisi email a 1/5/10 €
   (sono avvisi, non un blocco automatico della spesa).
6. La ricerca luoghi consuma poca quota: Google viene chiamato solo da
   3 caratteri dopo una breve pausa, posti salvati e recenti compaiono
   senza chiamate, e la stessa ricerca ripetuta entro 60 secondi riusa
   la risposta tenuta solo in memoria di sessione (mai su disco, come
   richiedono i termini Google Maps Platform per i contenuti Places).
7. Senza chiavi l’app resta in **modalità demo** e non inventa percorsi.

## Configurazione Supabase

1. Crea un progetto Supabase.
2. Esegui lo SQL in `supabase/migrations/001_itinera_trips.sql`.
3. Imposta URL e anon key in `.env.local`.
4. Per utenti autenticati: le policy RLS proteggono i viaggi per `owner_id`.
5. Condivisione pubblica: RPC `get_shared_trip(token)` (sola lettura, revocabile, scadenza opzionale).
6. Senza Supabase: funziona comunque il repository **locale** (`localStorage`).

## Configurazione assistente IA

1. **Gemini dedicato (consigliato):** `GEMINI_API_KEY` da
   [AI Studio](https://aistudio.google.com/apikey), chiave separata da
   quelle Maps: non riusare la chiave Maps per Gemini.
2. **Fallback a pagamento spento di default:** la sola `OPENAI_API_KEY`
   non basta; per accenderlo serve `OPENAI_FALLBACK_ENABLED=1`, con tetto
   giornaliero `OPENAI_DAILY_LIMIT` (default 20, max 100).
3. Di default l'assistente usa solo Gemini gratuito; se Gemini fallisce
   mostra un messaggio semplice, senza costi a sorpresa.
4. `/api/assistant/parse` usa output strutturato JSON; le località solo
   via Places; conferma UI prima dello store.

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
| Mappa / ricerca luogo / percorso live | Operativi in produzione |
| Places / Routes demo | Operativa senza chiavi |
| Preferenze + stati | Operativa |
| Esclusioni + verifica geometrica | Operativa |
| Condivisione Google Maps + segmenti | Operativa |
| Pedaggi Google Routes + ViaMichelin | Operativa (stime indipendenti) |
| Cronologia viaggi (auto locale) | Operativa |
| Monitora traffico sul percorso | Operativa (ritardo live vs statico Google) |
| Apri Maps sul percorso Itinera scelto | Operativa (waypoints geometria) |
| Share nativo / link pubblico locale | Operativa |
| Share cloud Supabase | Operativa (link con scadenza e annulla) |
| Persistenza locale | Operativa |
| Persistenza Supabase hybrid | Operativa (cloud senza account, legato al telefono) |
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

La CI GitHub **non è ancora attiva**: il contenuto pronto di
`.github/workflows/ci.yml` (lint, test e build a ogni pull request con
variabili fittizie, più audit dipendenze non bloccante) è nella
descrizione della PR #66 e va incollato a mano su `main`
(Add file → Create new file → quel percorso → incolla → Commit),
perché il connettore usato per le PR non può scrivere file workflow.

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

Itinera · verde petrolio · menta in Scuro · oro `#D4A017` solo accenti · Fraunces + Manrope.
