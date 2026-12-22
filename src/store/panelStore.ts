import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Brief } from "../ai/brief";
import type { Marks } from "../services/marks";
import type { Visit } from "../services/visit";

/** What the panel remembers between visits. It holds email text (the brief), so it stays in this browser. */
export type PanelRecords = {
  brief: Brief;
  marks: Marks;
  visit: Visit;
};

export interface PanelStore {
  get<K extends keyof PanelRecords>(key: K): Promise<PanelRecords[K] | undefined>;
  set<K extends keyof PanelRecords>(key: K, value: PanelRecords[K]): Promise<void>;
  clear(): Promise<void>;
}

interface PanelDb extends DBSchema {
  records: { key: string; value: unknown };
}

export function createIndexedDbPanelStore(name = "guc-smartmail-panel"): PanelStore {
  let dbPromise: Promise<IDBPDatabase<PanelDb>> | undefined;
  const db = () =>
    (dbPromise ??= openDB<PanelDb>(name, 1, {
      upgrade(database) {
        database.createObjectStore("records");
      }
    }));

  return {
    async get(key) {
      return (await (await db()).get("records", key)) as never;
    },
    async set(key, value) {
      await (await db()).put("records", value, key);
    },
    async clear() {
      await (await db()).clear("records");
    }
  };
}

export function createMemoryPanelStore(): PanelStore {
  const store = new Map<string, unknown>();
  return {
    async get(key) {
      return store.get(key) as never;
    },
    async set(key, value) {
      store.set(key, value);
    },
    async clear() {
      store.clear();
    }
  };
}
