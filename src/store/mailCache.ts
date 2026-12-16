import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { MailMessage } from "../types";

/** Local, per-profile store of fetched mail. Nothing here leaves the browser. */
export interface MailCache {
  getMany(ids: string[]): Promise<Map<string, MailMessage>>;
  putMany(messages: MailMessage[]): Promise<void>;
  /** Most recent cached messages, newest first (used to show the last scan instantly). */
  getRecent(limit: number): Promise<MailMessage[]>;
  clear(): Promise<void>;
}

type CachedMessage = MailMessage & { cachedAt: number };

interface SmartMailDb extends DBSchema {
  messages: {
    key: string;
    value: CachedMessage;
    indexes: { byReceivedAt: string };
  };
}

export const DB_NAME = "guc-smartmail";
const DB_VERSION = 1;

export function createIndexedDbMailCache(name = DB_NAME): MailCache {
  let dbPromise: Promise<IDBPDatabase<SmartMailDb>> | undefined;
  const db = () =>
    (dbPromise ??= openDB<SmartMailDb>(name, DB_VERSION, {
      upgrade(database) {
        const store = database.createObjectStore("messages", { keyPath: "id" });
        store.createIndex("byReceivedAt", "receivedAt");
      }
    }));

  return {
    async getMany(ids) {
      const database = await db();
      const transaction = database.transaction("messages");
      const found = await Promise.all(ids.map((id) => transaction.store.get(id)));
      await transaction.done;
      const result = new Map<string, MailMessage>();
      found.forEach((entry) => {
        if (entry) {
          result.set(entry.id, stripCacheFields(entry));
        }
      });
      return result;
    },

    async putMany(messages) {
      const database = await db();
      const transaction = database.transaction("messages", "readwrite");
      const cachedAt = Date.now();
      await Promise.all(messages.map((message) => transaction.store.put({ ...message, cachedAt })));
      await transaction.done;
    },

    async getRecent(limit) {
      const database = await db();
      const result: MailMessage[] = [];
      let cursor = await database.transaction("messages").store.index("byReceivedAt").openCursor(null, "prev");
      while (cursor && result.length < limit) {
        result.push(stripCacheFields(cursor.value));
        cursor = await cursor.continue();
      }
      return result;
    },

    async clear() {
      const database = await db();
      await database.clear("messages");
    }
  };
}

export function createMemoryMailCache(): MailCache {
  const store = new Map<string, MailMessage>();
  return {
    async getMany(ids) {
      return new Map(ids.flatMap((id) => (store.has(id) ? [[id, store.get(id)!] as const] : [])));
    },
    async putMany(messages) {
      messages.forEach((message) => store.set(message.id, message));
    },
    async getRecent(limit) {
      return [...store.values()].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, limit);
    },
    async clear() {
      store.clear();
    }
  };
}

function stripCacheFields({ cachedAt: _cachedAt, ...message }: CachedMessage): MailMessage {
  return message;
}
