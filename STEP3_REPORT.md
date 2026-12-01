# Step 3 – real offline translation

Verified in headless Chromium 157 against the **production build** served locally. It has **not** been deployed to Vercel from this environment, so deployed-URL behaviour is still to be confirmed with the one command at the end.

## 1. Integrated engine
| Engine | Status |
|---|---|
| **Bergamot (Marian) WASM** | **Integrated and verified end to end.** Runs in a Worker; models read from OPFS; pivoting through English supported. |
| **OPUS-MT ONNX / Transformers.js** | **Not integrated.** Reason in §7. The UI labels it "Not integrated" and never offers it. |

## 2. Real downloadable models (37 pairs, all verified)
Every one of the 111 files was checked over the network: HTTP 206 to a Range request, `access-control-allow-origin: *` and the exact byte size in the catalog. Sizes are real: the download is gzip, the on-device size is the unpacked file.

| Pair | Download | On device | COMET22 |
|---|---|---|---|
| en→es / es→en | 25.4 / 26.2 MB | 36.6 / 37.0 MB | 0.854 / 0.857 |
| en→fr / fr→en | 25.8 / 26.2 MB | 36.7 / 37.2 MB | 0.865 / 0.886 |
| en→de / de→en | 25.7 / 25.4 MB | 36.7 / 37.3 MB | 0.867 / 0.881 |
| en→it, en→pt | 26.5, 25.9 MB | 36.5, 36.3 MB | 0.866, 0.889 |
| en→ar / ar→en | 24.9 / 25.9 MB | 35.6 / 37.0 MB | 0.860 / 0.860 |
| ru→en, tr→en, uk→en (smaller "tiny" models) | 15.0, 15.2, 14.9 MB | 22.5, 22.6, 21.9 MB | 0.842, 0.866, 0.846 |

Full list (cs, bg, el, fi, hu, nl, pl, ro, sq, sv and more, mostly both directions): `public/catalog.json`. All are Mozilla Firefox Translations models, **MPL-2.0**. COMET scores are Mozilla's and are not comparable between different pairs.
A pair between two non-English languages (e.g. Spanish→French) works by pivoting through English when both halves are installed; the UI labels it "via English".

## 3. Exact free sources
| What | Where | Cost |
|---|---|---|
| App + `catalog.json` (51 KB) | Vercel Hobby static hosting | Free |
| Model files | `raw.githubusercontent.com/koulaxizis/oros-models/<commit>/…` – a public GitHub repo holding unmodified copies of Mozilla's models, pinned to commit `ec45d13b…` | Free, no account or key |
| Original source | Mozilla's registry in Google Cloud Storage | **Cannot be used from a web page: it sends no CORS headers** |

Not usable, checked: Mozilla's old GitHub model repo (its Git LFS objects return 410), jsDelivr (20 MB per-file limit on GitHub files; models are ~25 MB), GitHub release downloads (no CORS). Hugging Face and Mozilla's bucket could not be reached from my environment, so their CORS/Range behaviour is unverified here.

**Risk:** that mirror belongs to a third party. Make your own copy so you control it: `node scripts/mirror-models.mjs --out ../my-mirror en-es es-en …`, push it to your own public GitHub repo (free), then `npm run catalog -- --mirror YOU/REPO --ref <sha>`. `raw.githubusercontent.com` is not an official CDN and GitHub may throttle heavy traffic; the app downloads once per model and then reuses it, which keeps load low.

**Catalog hosting:** keep it on Vercel (`public/catalog.json`). It is small, same-origin (no CORS) and versioned with each deploy. A saved copy is kept in the browser so the Available tab and manual import still work offline.

## 4. `.env.local`
```
VITE_APP_NAME=Offline Translator
VITE_APP_SHORT_NAME=Translator
VITE_APP_TAGLINE=Translate privately, on your own device.
VITE_CATALOG_URL=/catalog.json
```
## 5. Vercel Hobby environment variables
Same four variables, under Project → Settings → Environment Variables (Production, Preview). Optional: all have defaults. Framework preset *Vite*; `vercel.json` sets the SPA rewrite and cache headers. No secrets exist or are needed: nothing private is in the frontend, no Vercel Functions are used and no paid service is called.

## 6. Cloudflare R2
**Not needed, not used.** It is only worth considering if GitHub throttles you; its free tier would work, but `r2.dev` URLs are rate-limited and meant for testing and a custom domain (not free) is the supported production route. I have not set it up.

## 7. Offline test results (20 / 20 checks, `spikes/verify-offline.py`)
1. App opens; catalog lists 37 real models; service worker registers. ✅
2. Real download of en→es, es→en, en→fr from the GitHub mirror; progress, gunzip, SHA-256 against Mozilla's published hashes; installed. ✅
3. OPFS holds exactly the verified unpacked files (no leftovers); IndexedDB holds metadata. ✅
4. Browser closed completely, reopened with the same profile: 3 models still installed. ✅
5. Network disabled: app shell loads. ✅
6. Offline translations (real output):
   - `Where is the nearest train station?` → `¿Dónde está la estación de tren más cercana?`
   - es→en returns `Where is the nearest train station?`
   - es→fr (pivot via English): `J'aimerais prendre un café, s'il vous plaît.`
   - Multi-paragraph input keeps its line structure. ✅
7. Zero external requests while offline and translating (81 same-origin requests, all engine/app files). No translation API exists in the code. ✅
8. After restart: **0** model downloads; installed models reused. ✅
Also verified: remove; manual import (rejects an incomplete set, then a verified import translates offline); a wrong checksum fails and the bad file is deleted; pause, cancel and resume after a dropped connection (retry sent `Range: bytes=5045439-` to the real host and completed). Step 2 regression: 48 screenshots with no console errors or overflow, 35 behavioural checks, 17 unit tests.
Measured: model load 0.3 s, first three sentences 0.7 s, ~40 MB JS heap (headless Chromium, desktop-class CPU).

## 8. Limitations – read these
- **English↔Urdu is not available.** Mozilla publishes no Urdu models. The only candidates are Helsinki-NLP `opus-mt-en-ur` (Tatoeba BLEU 12.1, weak) and `opus-mt-ur-en` (BLEU 23.2). Their repos hold only PyTorch/TensorFlow weights (~306 MB each); I found no ONNX conversion. Getting Urdu means converting them yourself with Hugging Face Optimum, quantising and hosting the result (a free GitHub repo works if each file is under 100 MB). Expect modest quality for en→ur. That work and the Transformers.js engine, is the proposed Step 4.
- **Not deployed to Vercel** from here; run `python3 spikes/verify-offline.py https://YOUR-APP.vercel.app` after deploying (the script downloads real models, so use a Chromium that can reach GitHub).
- Tested in Chromium only. Safari/iOS (storage eviction, memory), Firefox and Android are unverified. Multi-threaded WASM needs cross-origin isolation headers; Bergamot runs single-threaded and was fast enough.
- Hugging Face as an alternative host is unverified from here. Model hosting depends on GitHub availability until you make your own mirror.
- CJK pairs (en↔ja/zh) use split vocabularies and are excluded for now.
- Interface strings for Arabic/Urdu still need native-speaker review.
