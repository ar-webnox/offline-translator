#!/usr/bin/env node
// Creates a folder you can push to YOUR OWN free public GitHub repo so model hosting does not depend on a third party.
//   node scripts/mirror-models.mjs --out ../my-model-mirror en-es es-en en-fr fr-en
//   cd ../my-model-mirror && git init && git add . && git commit -m "models" && (create a public repo, push)
//   node scripts/build-catalog.mjs --mirror YOURNAME/my-model-mirror --ref <pushed-commit-sha>
// Files are copied unmodified from the source mirror (Mozilla Firefox Translations models, MPL-2.0). Keep the repo under ~1 GB.
import { mkdirSync, writeFileSync, createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const out = arg("out", "model-mirror"), src = arg("source", "koulaxizis/oros-models"), ref = arg("ref", "ec45d13b98a6b678ed023877250d142461b1bc8a");
const pairs = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
if (!pairs.length) { console.error("List pairs, e.g. en-es es-en"); process.exit(1); }
const base = `https://raw.githubusercontent.com/${src}/${ref}`;
const index = await (await fetch(`${base}/translate/index.json`)).json();
const subset = { ...index, pairs: {} };
for (const pair of pairs) {
  const p = index.pairs[pair]; if (!p) { console.error(`Unknown pair ${pair}`); process.exit(1); }
  subset.pairs[pair] = p; mkdirSync(`${out}/translate/${pair}/${p.folder}`, { recursive: true });
  for (const f of Object.values(p.files)) {
    const res = await fetch(`${base}/translate/${pair}/${p.folder}/${f.n}.gz`); if (!res.ok) throw new Error(`${res.status} ${f.n}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(`${out}/translate/${pair}/${p.folder}/${f.n}.gz`));
    console.log("copied", pair, f.n);
  }
}
writeFileSync(`${out}/translate/index.json`, JSON.stringify(subset, null, 1));
writeFileSync(`${out}/README.md`, "Unmodified copies of Mozilla Firefox Translations models (MPL-2.0). See translate/index.json for sizes and SHA-256.\n");
console.log(`Done. Push ${out}/ to a public GitHub repo, then run scripts/build-catalog.mjs --mirror OWNER/REPO --ref <sha>.`);
