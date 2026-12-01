import { useEffect, useState } from "react";
import { brand } from "@/config/brand";
import { fetchCatalog, savedCatalog } from "./catalog";
import type { Catalog } from "./types";

/** Catalog for read-only decisions (which pairs exist). Starts from the copy saved on this device, refreshes quietly. */
export function useCatalog(): Catalog | null {
  const [catalog, setCatalog] = useState<Catalog | null>(() => (brand.catalogUrl ? savedCatalog() : null));
  useEffect(() => {
    if (!brand.catalogUrl) return;
    const ac = new AbortController();
    fetchCatalog(ac.signal).then((r) => setCatalog(r.catalog)).catch(() => undefined);
    return () => ac.abort();
  }, []);
  return catalog;
}
