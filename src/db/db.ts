import Dexie, { type EntityTable } from "dexie";
import { brand } from "@/config/brand";
import type { InstalledModel } from "@/models/types";

export interface HistoryEntry { id?: number; createdAt: number; from: string; to: string; source: string; target: string; engineId: string }
export interface FavoriteEntry { id?: number; createdAt: number; from: string; to: string; source: string; target: string }

class StudioDB extends Dexie {
  models!: EntityTable<InstalledModel, "id">;
  history!: EntityTable<HistoryEntry, "id">;
  favorites!: EntityTable<FavoriteEntry, "id">;
  constructor() {
    super(`${brand.storageKey}-db`);
    this.version(1).stores({
      models: "id, engine, status, from, to",
      history: "++id, createdAt",
      favorites: "++id, createdAt",
    });
  }
}
export const db = new StudioDB();
