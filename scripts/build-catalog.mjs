#!/usr/bin/env node
// Generates public/catalog.json (the small file hosted on Vercel) from a model mirror's translate/index.json.
//
//   node scripts/build-catalog.mjs                                   # defaults below
//   node scripts/build-catalog.mjs --mirror YOURNAME/YOURREPO --ref <commit-sha>
//
// Model files are NEVER hosted on Vercel. The catalog only points at them (pinned to a commit so they are immutable).
// The mirror holds unmodified copies of Mozilla's Firefox Translations models (MPL-2.0) because Mozilla's own bucket
// sends no CORS headers and so cannot be fetched from a web page.
import { writeFileSync } from "node:fs";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const mirror = arg("mirror", "koulaxizis/oros-models");
let ref = arg("ref", "");
const out = arg("out", "public/catalog.json");
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };

if (!ref) { // resolve HEAD to an immutable commit
  const r = await (await get(`https://api.github.com/repos/${mirror}/commits/HEAD`)).json().catch(() => null);
  ref = r?.sha ?? "";
  if (!ref) throw new Error("Pass --ref <commit-sha> (GitHub API rate limit reached or repo not found).");
}
const base = `https://raw.githubusercontent.com/${mirror}/${ref}`;
const index = await (await get(`${base}/translate/index.json`)).json();

const SKIP_ROLES = new Set(["srcvocab", "trgvocab"]); // CJK pairs use split vocabularies; not integrated yet
const entries = [];
for (const [pair, p] of Object.entries(index.pairs).sort()) {
  const [from, to] = pair.split("-");
  if (Object.keys(p.files).some((r) => SKIP_ROLES.has(r))) continue;
  const files = ["model", "lex", "vocab"].map((role) => {
    const f = p.files[role];
    return { role, path: f.n, url: `${base}/translate/${pair}/${p.folder}/${f.n}.gz`, compression: "gzip", bytes: f.size, downloadBytes: f.gz, sha256: f.sha };
  });
  const comet = p.metrics?.comet22 ?? 0;
  entries.push({
    id: `bergamot-${from}-${to}-${index.registryGenerated.slice(0, 10)}`,
    engine: "bergamot", from, to, version: index.registryGenerated.slice(0, 10),
    bytes: files.reduce((a, f) => a + f.bytes, 0), downloadBytes: files.reduce((a, f) => a + f.downloadBytes, 0),
    license: "MPL-2.0", attribution: "Mozilla Firefox Translations (Bergamot / Marian)",
    architecture: p.architecture, metrics: { comet22: comet, bleu: Math.round((p.metrics?.bleu ?? 0) * 10) / 10 }, files,
  });
}
const catalog = { schema: 1, generatedAt: new Date().toISOString(), source: { mirror, ref, registry: index.source, registryGenerated: index.registryGenerated }, models: entries };
writeFileSync(out, JSON.stringify(catalog));
console.log(`${entries.length} models -> ${out} (${(JSON.stringify(catalog).length / 1024).toFixed(1)} KB), mirror ${mirror}@${ref.slice(0, 10)}`);
