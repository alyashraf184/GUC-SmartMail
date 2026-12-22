import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { MailMessage } from "../types";

/** Local, per-profile store of fetched mail. Nothing here leaves the browser. */
export interface MailCache {
  getMany(ids: string[]): Promise<Map<string, MailMessage>>;
  putMany(messages: MailMessage[]): Promise<void>;
  /** Most recent cached messages, newest first (used to show the last scan instantly). */
  getRecent(limit: number): Promise<MailMessage[]>;
  /** Forgets mail that left the inbox (saved, not listed, and newer than `since`) and mail that is simply old. */
  prune(options: PruneOptions): Promise<void>;
  clear(): Promise<void>;
}

export type PruneOptions = { listed: string[]; since: string; now?: number };

/** Saved mail is only a copy to work from, so it never needs to go back further than a semester. */
const KEEP_MS = 180 * 24 * 36e5;
const KEEP_COUNT = 1000;

function isStale({ id, receivedAt }: MailMessage, position: number, { listed, since, now = Date.now() }: { listed: Set<string>; since: string; now?: number }) {
  return !listed.has(id) && (receivedAt > since || position >= KEEP_COUNT || now - Date.parse(receivedAt) > KEEP_MS);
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

    async prune({ listed, since, now }) {
      const ids = new Set(listed);
      const transaction = (await db()).transaction("messages", "readwrite");
      let cursor = await transaction.store.index("byReceivedAt").openCursor(null, "prev");
      for (let position = 0; cursor; position += 1) {
        if (isStale(cursor.value, position, { listed: ids, since, now })) {
          await cursor.delete();
        }
        cursor = await cursor.continue();
      }
      await transaction.done;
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
    async prune({ listed, since, now }) {
      const ids = new Set(listed);
      [...store.values()]
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
        .forEach((message, position) => {
          if (isStale(message, position, { listed: ids, since, now })) {
            store.delete(message.id);
          }
        });
    },
    async clear() {
      store.clear();
    }
  };
}

function stripCacheFields({ cachedAt: _cachedAt, ...message }: CachedMessage): MailMessage {
  return message;
}
