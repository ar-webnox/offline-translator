import { create } from "zustand";

export type ToastTone = "neutral" | "success" | "error" | "warning";
export interface Toast { id: number; tone: ToastTone; title: string; body?: string }

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">, ttl?: number) => number;
  dismiss: (id: number) => void;
}
let next = 1;
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t, ttl = 4200) => {
    const id = next++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    if (ttl > 0) setTimeout(() => get().dismiss(id), ttl);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
export const toast = {
  show: (title: string, body?: string) => useToasts.getState().push({ tone: "neutral", title, body }),
  success: (title: string, body?: string) => useToasts.getState().push({ tone: "success", title, body }),
  error: (title: string, body?: string) => useToasts.getState().push({ tone: "error", title, body }, 7000),
  warning: (title: string, body?: string) => useToasts.getState().push({ tone: "warning", title, body }, 6000),
};
