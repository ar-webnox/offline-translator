# Phase 0 spike report

Environment: headless Chromium 157 (Playwright) on Linux, `localhost` (secure context), run twice: plain and cross-origin isolated (COOP/COEP).
Reproduce: `python3 spikes/make_model.py && npx vite build -c spikes/vite.s2.config.mjs && python3 spikes/run.py` (writes `spikes/results.json`).
Product-level checks: `spikes/e2e.py` (13 routes × 3 viewports × 2 themes) and `spikes/e2e2.py` (35 behavioural assertions).

## Results

| # | Spike | Result | Evidence |
|---|---|---|---|
| S1 | Bergamot WASM in a Worker | **Runtime verified. Translation not verified.** | `@mkljczk/bergamot-translator@0.4.16` boots in a classic Worker in 140–280 ms, SIMD present, identical in plain and isolated mode. A deliberately invalid model is rejected cleanly. |
| S2 | OPUS-MT ONNX via Transformers.js | **Runtime verified. OPUS-MT inference not verified.** | Transformers.js 4.3.2 + ONNX Runtime Web create a session and run a graph in a module Worker (self-hosted WASM, 1 thread plain / 4 threads isolated; correct output). No real OPUS-MT weights could be fetched. |
| S3 | OPFS storage and retrieval | **Verified** | 96 MB written in a Worker with a sync access handle, interrupted at 40 %, resumed with HTTP `Range`, streaming SHA-256 verified (~0.6 s), 96 MB read back in ~0.1 s, deleted, usage returned to 0. Quota reported 10 GB. |
| S4 | Offline + mobile | **Offline verified in Chromium; mobile only emulated** | Production build: service worker precaches the shell; reload with the network disabled works for `/`, `/translate`, `/models`, `/settings`; Arabic fonts render offline. Mobile = Chromium viewport/touch emulation only. |
| – | Download manager (built from S3) | **Verified end-to-end** | Real download → hash verify → install → remove in the dev build; a file with a wrong checksum ends `failed` and is never marked installed. |

## Blockers and unverified items (not hidden)

1. **No real translation model could be tested.** The sandbox cannot reach Hugging Face or Mozilla's model bucket and cloning the model repository timed out. Quality, latency and memory per pair are unmeasured. First task of Step 3: run Bergamot with a real `enes`/`esen` model on a developer machine and record numbers.
2. **WebGPU unverified.** The API exists in Workers but the sandbox has no GPU adapter.
3. **Safari/iOS, Firefox and Android not tested.** Storage eviction, OPFS quota and tab memory limits on iOS remain the highest risks. Needs real devices.
4. **`persist()` was not granted** in headless mode (browsers grant it by engagement heuristics). Real-device behaviour is unknown.
5. **Browser Translator API** presence depends on the browser; the UI probes it live and never assumes it.

## Architecture adjustments made from the findings

| Finding | Adjustment |
|---|---|
| The Bergamot npm package ships a **5.2 MB** WASM (not a 400 MB bundle) and takes model bytes through a pluggable `backing`. Its default registry URL points at a Google storage bucket. | The Bergamot adapter supplies a custom `backing` that returns `ArrayBuffer`s from OPFS. The engine never touches the network. |
| A corrupt model makes Bergamot **abort the whole WASM instance** (`Aborted()`), killing that worker. | Hash-verify before load (already enforced by the installer) and add a worker **supervisor** that restarts a dead engine. Planned for Step 3. |
| Transformers.js loads ORT WASM from a CDN by default; ORT WASM is 14 MB (CPU) / 28 MB (WebGPU build). A naive bundle inlined ~70 MB. | Bundle with the `onnxruntime-web-use-extern-wasm` resolve condition and self-host the WASM as part of the **OPUS engine pack** (downloaded when that engine is enabled, kept out of the app shell). Remote models disabled. |
| `crypto.subtle.digest` needs the whole file in memory. | Streaming SHA-256 with `hash-wasm`, per file (implemented). |
| Multi-threading needs cross-origin isolation; it works under COOP/COEP when everything is same-origin. | Host must send COOP/COEP (or a service-worker shim); single-thread fallback stays supported. |
| `createSyncAccessHandle` is worker-only; `createWritable` also exists on the main thread in Chromium. | Downloads run in a dedicated worker (implemented in `src/models/download.worker.ts`). |
