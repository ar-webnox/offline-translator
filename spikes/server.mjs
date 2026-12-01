// Spike-only static server. Serves harness pages, package runtime files and a deterministic
// Range-capable blob endpoint. ISOLATED=1 adds COOP/COEP (cross-origin isolation).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT || 8081);
const isolated = process.env.ISOLATED === "1";
const mounts = {
  "/bergamot/": "node_modules/@mkljczk/bergamot-translator/worker/",
  "/ort/": "node_modules/onnxruntime-web/dist/",
  "/vendor/": "node_modules/@huggingface/transformers/dist/",
  "/hash/": "node_modules/hash-wasm/dist/",
  "/assets/": "spikes/assets/",
  "/real/": "/tmp/real/",
  "/": "spikes/pages/",
};
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".json": "application/json" };

function blobByte(i) { // deterministic pseudo-random byte stream by absolute offset
  let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x & 255;
}
function blobChunk(start, end) { const b = Buffer.allocUnsafe(end - start); for (let i = 0; i < b.length; i++) b[i] = blobByte(start + i); return b; }
const shaCache = new Map();
function blobSha(size) {
  if (!shaCache.has(size)) { const h = crypto.createHash("sha256"); for (let o = 0; o < size; o += 1 << 20) h.update(blobChunk(o, Math.min(size, o + (1 << 20)))); shaCache.set(size, h.digest("hex")); }
  return shaCache.get(size);
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const base = { "Cache-Control": "no-store", "Cross-Origin-Resource-Policy": "same-origin" };
  if (isolated) { base["Cross-Origin-Opener-Policy"] = "same-origin"; base["Cross-Origin-Embedder-Policy"] = "require-corp"; }
  const m = url.pathname.match(/^\/blob\/(\d+)(\/sha256)?$/);
  if (m) {
    const size = Number(m[1]) * 1024 * 1024;
    if (m[2]) { res.writeHead(200, { ...base, "Content-Type": "text/plain" }); return res.end(blobSha(size)); }
    let start = 0, end = size - 1, status = 200;
    const r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (r) { start = r[1] ? Number(r[1]) : 0; end = r[2] ? Number(r[2]) : size - 1; status = 206; }
    const h = { ...base, "Content-Type": "application/octet-stream", "Accept-Ranges": "bytes", "Content-Length": end - start + 1 };
    if (status === 206) h["Content-Range"] = `bytes ${start}-${end}/${size}`;
    res.writeHead(status, h);
    let o = start;
    const pump = () => { while (o <= end) { const e = Math.min(end + 1, o + (1 << 20)); if (!res.write(blobChunk(o, e))) { o = e; return res.once("drain", pump); } o = e; } res.end(); };
    return pump();
  }
  for (const [prefix, dir] of Object.entries(mounts)) {
    if (!url.pathname.startsWith(prefix)) continue;
    let rel = url.pathname.slice(prefix.length) || "index.html";
    const base0 = path.isAbsolute(dir) ? dir : path.join(root, dir);
    const file = path.join(base0, rel);
    if (!file.startsWith(base0) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) continue;
    res.writeHead(200, { ...base, "Content-Type": mime[path.extname(file)] || "application/octet-stream", "Content-Length": fs.statSync(file).size });
    return fs.createReadStream(file).pipe(res);
  }
  res.writeHead(404, base); res.end("not found");
}).listen(port, () => console.log("spike server on", port, isolated ? "(isolated)" : ""));
