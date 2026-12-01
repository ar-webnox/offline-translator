# Step 4 – reliability, performance, offline testing, polish

Baseline: `offline-translation-studio-step3.zip`. Everything below was run against the **production build** in real headless Chromium 157 with **real model files** from the free GitHub mirror. No stand-in models or mocked translations were used as proof.

## What changed
**Translation reliability**
- Errors are now classified (`src/engines/errors.ts`): *unsupported pair* (no model exists, even through English) is distinct from *model not installed*, *model damaged*, *engine unavailable* and *temporary engine failure*. The UI says which and only temporary failures offer "Try again".
- A model is hash-checked the first time it is used in a session. A same-size corrupted file (which a size check cannot see) is refused with a clear message; nothing is returned as a translation. Missing or truncated files are caught earlier.
- Worker communication: per-call timeouts, replacement after a crash, one clean retry, Stop really stops work, empty engine output is an error and a result identical to the input is shown as a warning and never saved to history.
- Language detection was unreliable on one-line sentences (the trigram detector ranked Romanian first for an English sentence). Added a function-word + script layer; tested on a sentence in each of the 20 source languages, plus a cost cap for long text.
- Input limit of 20,000 characters, enforced in the UI and the engine; progress shown per paragraph batch.

**Models and storage**
- Interrupted or short downloads retry automatically (resuming with HTTP Range); stalled connections time out after 30 s with progress kept.
- Installed models whose files disappear (browser cleared storage) are flagged, never deleted. A failed repair, low-space cleanup or removal never touches a working installed model.
- New **Verify** (re-hash against the official checksum) and **Try again/repair** on installed models, re-downloading only the damaged file. Installed-model storage total shown.
- Unsupported browsers (no OPFS, no gzip, no IndexedDB) get an explanation, disabled downloads and no failed attempts. Low free space is refused up front.
- Engine runtime files are stored in a version-named folder and old cached copies are removed, so an upgraded engine can never be served stale.

**Performance**
- Model buffers are transferred to the Worker instead of copied. Loaded-model count adapts to device memory (1–3). The engine Worker is released after 5 idle minutes. Engine files load only when a model is installed or used. Language detection and counters no longer run on every keystroke over 20,000 characters. No autofocus on touch devices (it opened the keyboard unprompted).

**Deployment bug fixed (found by testing a fresh copy):** `.npmrc` sets `ignore-scripts=true`, which also skips `prebuild`, so a clean checkout (including Vercel) would have built **without the engine runtime files** and translation would have failed. `dev` and `build` now run `scripts/prepare-engines.mjs` explicitly.

**Misleading UI fixed:** Documents and Camera/OCR no longer imply an engine is "missing" (they are simply not built); header badge reports installed models rather than "engine ready"; Home statuses corrected; licences listed in Settings.
**Accessibility:** contrast, accessible-name and definition-list violations fixed; axe-core reports none on 12 routes in light and dark. Scrollbar fallback for older WebKit.

## Test results (all run on the final build; the unit/type/build/offline/reliability checks were repeated on a fresh copy of the ZIP with the patch applied)
| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | clean |
| Unit tests | 44 / 44 |
| Production build | passes; main JS 567 kB (182 kB gzip), engine WASM 5.2 MB loaded on demand, no model files in `dist` |
| **Real translation, every catalog pair** (`verify-all-pairs`) | **37 / 37** – installed through the app, translated a real sentence, output language and meaning checked, model removed |
| Offline workflow (`verify-offline`): download → verify → restart browser → offline → translate → no external requests → no re-download; import, tamper | 20 / 20 |
| Reliability (`verify-reliability`): corruption, missing file, repair, unsupported pair, limits, unchanged output, Stop, responsiveness, history/favorites, settings, auto-retry, simulated no-OPFS and low storage | 37 / 37 |
| PWA (`verify-pwa`): registration, update prompt, update applied only on request, models kept, offline after update | 8 / 8 |
| Pause / resume / cancel against the real host | pass |
| Emulated Pixel 7 + 6× CPU throttle: 100-paragraph translation | pass, max frame gap 173 ms |
| Accessibility (`verify-a11y`) | 6 / 6, no axe violations |
| Step 2 e2e: 13 routes × 3 viewports × 2 themes; behavioural suite | 48 screenshots, no errors/overflow; 33 / 33 |

Measured: a 140-paragraph job (about 12,000 characters) finished in about 8 s with the UI never blocked more than 61 ms.

## Free-infrastructure check
Static audit: no API keys, secrets or serverless functions; no external hostnames in the code; every model URL (111 files) is `raw.githubusercontent.com` pinned to a commit; `dist` has no model files. Vercel serves only the app and the 51 KB catalog.

## NOT tested / limitations
- **Only Chromium was tested.** Safari, Firefox and real Android/iOS devices were not. "Low-end phone" results are an emulation (viewport + CPU throttle); real-device memory and the cost of the first-use hash check on slow phones are unmeasured. The no-OPFS and low-storage paths were exercised by simulation, not on a real unsupported browser.
- Not deployed to Vercel from here. Run any `verify-*.py` with your URL as the first argument.
- Hugging Face and Mozilla's own bucket remain unreachable from my environment; model hosting still depends on the GitHub mirror (make your own with `scripts/mirror-models.mjs`).
- **English↔Urdu is still unavailable** (no Mozilla model; OPUS-MT ONNX not integrated). Documents, OCR and Dictionary are not implemented (labels now say so).
- Automated accessibility tools find only part of the problems; no screen-reader testing. Arabic/Urdu strings still partly English and unreviewed by a native speaker.
- Main JS chunk is above Vite's 500 kB advisory; not split.

## Manual steps
None required. Optional: your own model mirror (`node scripts/mirror-models.mjs …`, then `npm run catalog`) and deploying then running a `verify-*.py` against the live URL.
