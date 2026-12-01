import { probeWorkerStorage } from "@/lib/compat";
export type CapState = "yes" | "no" | "unknown";
export interface Capability { id: string; label: string; state: CapState; detail: string; why: string }

const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

/** Real feature detection – nothing here is assumed. Results come from the running browser. */
export async function probeCapabilities(): Promise<Capability[]> {
  const c = (id: string, label: string, ok: boolean | null, yes: string, no: string, why: string): Capability => ({ id, label, state: ok === null ? "unknown" : ok ? "yes" : "no", detail: ok === null ? "Could not be determined" : ok ? yes : no, why });
  const out: Capability[] = [];
  out.push(c("secure", "Secure context", window.isSecureContext, "HTTPS or localhost", "Plain HTTP", "Required for storage, service workers and camera."));
  out.push(c("sw", "Offline app shell", "serviceWorker" in navigator, "Service workers supported", "Not supported", "Lets the app itself load without a connection."));
  out.push(c("opfs", "Model storage (OPFS)", !!navigator.storage?.getDirectory, "Origin private file system available", "Not available", "Where downloaded models are stored."));
  let persisted: boolean | null = null;
  try { persisted = (await navigator.storage?.persisted?.()) ?? null; } catch { persisted = null; }
  out.push(c("sync", "Safe file writes in Workers", await probeWorkerStorage(), "Supported", "Not supported – models can’t be installed", "Used to write model files without loading them into memory."));
  out.push(c("gzip", "Built-in gzip decompression", typeof DecompressionStream !== "undefined", "Supported", "Not supported – models can’t be installed", "Model downloads are compressed to save data."));
  out.push(c("persist", "Persistent storage", persisted, "Granted – the browser won’t evict models", "Not granted – the browser may clear models under storage pressure", "Protects downloaded models from automatic cleanup."));
  out.push(c("wasm", "WebAssembly", typeof WebAssembly === "object", "Supported", "Not supported", "Runs the Bergamot engine."));
  out.push(c("simd", "WebAssembly SIMD", (() => { try { return WebAssembly.validate(SIMD_PROBE); } catch { return false; } })(), "Supported", "Not supported – translation will be slower", "Speeds up neural inference."));
  out.push(c("threads", "Multi-threaded WebAssembly", window.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined", "Cross-origin isolated", "Not isolated – single-threaded fallback", "Requires COOP/COEP headers from the host."));
  let gpu: boolean | null = null;
  try { gpu = "gpu" in navigator ? !!(await (navigator as Navigator & { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter()) : false; } catch { gpu = false; }
  out.push(c("webgpu", "WebGPU", gpu, "GPU adapter available", "No GPU adapter", "Optional acceleration for ONNX engines."));
  out.push(c("builtin", "Browser built-in translator", "Translator" in self, "Translator API present", "Not present", "Desktop Chrome/Edge only; the browser manages these models."));
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  out.push({ id: "memory", label: "Device memory", state: mem ? "yes" : "unknown", detail: mem ? `About ${mem} GB (browser-reported, rounded)` : "Not reported by this browser", why: "Large models need enough memory to load." });
  out.push({ id: "cores", label: "CPU threads", state: navigator.hardwareConcurrency ? "yes" : "unknown", detail: navigator.hardwareConcurrency ? `${navigator.hardwareConcurrency} logical processors` : "Not reported", why: "More threads allow faster batch translation." });
  return out;
}
