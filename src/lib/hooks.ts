import { useCallback, useEffect, useState } from "react";

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    addEventListener("online", up); addEventListener("offline", down);
    return () => { removeEventListener("online", up); removeEventListener("offline", down); };
  }, []);
  return online;
}

export interface StorageInfo { loading: boolean; supported: boolean; usage: number; quota: number; persisted: boolean | null }
export function useStorage(): StorageInfo & { refresh: () => Promise<void>; requestPersist: () => Promise<boolean> } {
  const [s, setS] = useState<StorageInfo>({ loading: true, supported: true, usage: 0, quota: 0, persisted: null });
  const refresh = useCallback(async () => {
    if (!navigator.storage?.estimate) { setS({ loading: false, supported: false, usage: 0, quota: 0, persisted: null }); return; }
    const [est, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.().catch(() => null) ?? Promise.resolve(null)]);
    setS({ loading: false, supported: true, usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const requestPersist = useCallback(async () => {
    const ok = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    await refresh();
    return ok;
  }, [refresh]);
  return { ...s, refresh, requestPersist };
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

export function useMediaQuery(query: string): boolean {
  const [m, setM] = useState(() => matchMedia(query).matches);
  useEffect(() => { const mq = matchMedia(query); const f = () => setM(mq.matches); mq.addEventListener("change", f); f(); return () => mq.removeEventListener("change", f); }, [query]);
  return m;
}
