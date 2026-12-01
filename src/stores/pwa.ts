import { create } from "zustand";
import { registerSW } from "virtual:pwa-register";

interface PwaState { offlineReady: boolean; needRefresh: boolean; apply: () => void }
export const usePwa = create<PwaState>(() => ({ offlineReady: false, needRefresh: false, apply: () => {} }));

/** Registers the service worker (production builds only). Updates are applied on request, never mid-session. */
export function initPwa() {
  const update = registerSW({
    onOfflineReady: () => usePwa.setState({ offlineReady: true }),
    onNeedRefresh: () => usePwa.setState({ needRefresh: true }),
  });
  usePwa.setState({ apply: () => void update(true) });
}
