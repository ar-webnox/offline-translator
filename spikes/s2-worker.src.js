// Bundled by esbuild for the spike. Same ORT build Transformers.js v4 uses.
import * as T from "@huggingface/transformers";
import * as ort from "onnxruntime-web/webgpu";

self.onmessage = async (e) => {
  const r = {};
  try {
    r.transformersVersion = T.env.version;
    r.hasPipeline = typeof T.pipeline === "function";
    r.hasModelRegistry = typeof T.ModelRegistry !== "undefined";
    r.hasUseWasmCache = "useWasmCache" in T.env;
    r.defaultRemoteHost = T.env.remoteHost;
    // Offline hardening: never reach the network from the engine.
    T.env.allowRemoteModels = false; T.env.allowLocalModels = true;
    ort.env.wasm.wasmPaths = e.data.origin + "/ort/";
    ort.env.wasm.numThreads = e.data.threads;
    const t0 = performance.now();
    const buf = await (await fetch(e.data.origin + "/assets/tiny.onnx")).arrayBuffer();
    const sess = await ort.InferenceSession.create(buf, { executionProviders: ["wasm"] });
    r.sessionMs = Math.round(performance.now() - t0);
    const y = await sess.run({ x: new ort.Tensor("float32", Float32Array.from([1, 2, 3, 4]), [1, 4]) });
    r.output = Array.from(y.y.data);
    r.outputCorrect = JSON.stringify(r.output) === JSON.stringify([81, 91, 101, 111]);
    r.requestedThreads = e.data.threads;
    r.gpuApiInWorker = !!(self.navigator && navigator.gpu);
    if (r.gpuApiInWorker) { try { const a = await navigator.gpu.requestAdapter(); r.gpuAdapter = !!a; } catch (err) { r.gpuAdapter = false; } }
  } catch (err) { r.error = String(err && err.message || err); }
  postMessage(r);
};
