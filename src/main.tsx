import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { App } from "./app/App";
import { initPwa } from "./stores/pwa";
import { brand } from "./config/brand";
import { registerEngine } from "./engines/registry";
import { bergamotEngine } from "./engines/bergamot/engine";

registerEngine(bergamotEngine);

document.title = brand.name;
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
if (import.meta.env.PROD) initPwa();
if (import.meta.env.DEV) void Promise.all([import("./models/manager"), import("./db/db"), import("./engines/bergamot/engine")]).then(([m, d, e]) => { (window as unknown as Record<string, unknown>).__studio = { ...m, ...d, ...e }; });
