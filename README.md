# Offline Translation Studio – foundation (Step 2)

Vite + React 19 + TypeScript (strict) + Tailwind v4. Real offline translation with Bergamot (Marian) WASM. Model files are never bundled or hosted on Vercel. See STEP3_REPORT.md.

## Run
```
npm install --ignore-scripts      # --ignore-scripts skips onnxruntime-node's native download (not needed in the browser)
npm run dev                       # http://localhost:5173
npm run build && npm run preview  # production build + service worker (offline) on :4173
npm test                          # unit tests
npm run typecheck
```

## Product name is configuration
Set `VITE_APP_NAME` (and `VITE_APP_SHORT_NAME`, `VITE_APP_TAGLINE`) in `.env`. Nothing else hard-codes a name. See `src/config/brand.ts`, `vite.config.ts`.

## Model catalog
`VITE_CATALOG_URL=/catalog.json` (default) serves `public/catalog.json` from Vercel. Regenerate with `npm run catalog`. Model files live on a free public GitHub mirror pinned by commit (`scripts/mirror-models.mjs` makes your own). Schema: `src/models/catalog.ts`.

## Verify offline behaviour
`npm run build && sh spikes/servers.sh && python3 spikes/verify-offline.py` (or pass your deployed URL).

## Layout
```
src/app        shell, routes, navigation
src/pages      Home, Translator, Documents, Camera, Dictionary, History, Favorites, Models, Settings
src/components reusable UI (ui/ = primitives), ModelCard, LanguagePicker
src/engines    engine contract, registry (empty), live capability probes
src/models     catalog, OPFS helpers, download worker, manager (state machine)
src/db         Dexie schema (models, history, favorites)
src/i18n       en / ar / ur strings, direction handling
spikes/        Phase 0 harness and e2e scripts   SPIKE_REPORT.md  results
```
Adding an engine: implement `TranslationEngine` (`src/engines/types.ts`) and call `registerEngine()`. Routing, status messages, history and the Translate button react automatically.
