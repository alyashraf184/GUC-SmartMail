import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { DigestCache, EmailDigest } from "../ai/brief";

type StoredDigest = { key: string; digest: EmailDigest; cachedAt: number };

interface DigestDb extends DBSchema {
  digests: {
    key: string;
    value: StoredDigest;
    indexes: { byCachedAt: number };
  };
}

/** Keeps the store from growing forever; old digests are cheap to regenerate. */
const MAX_DIGESTS = 2000;
/** Digests are copies of email text, so they go when the saved mail does. */
const KEEP_MS = 180 * 24 * 36e5;

/** AI digests per email, in this browser only. Separate from the mail cache so each can evolve alone. */
export function createIndexedDbDigestCache(name = "guc-smartmail-ai"): DigestCache {
  let dbPromise: Promise<IDBPDatabase<DigestDb>> | undefined;
  const db = () =>
    (dbPromise ??= openDB<DigestDb>(name, 1, {
      upgrade(database) {
        database.createObjectStore("digests", { keyPath: "key" }).createIndex("byCachedAt", "cachedAt");
      }
    }));

  return {
    async getMany(keys) {
      const transaction = (await db()).transaction("digests");
      const found = await Promise.all(keys.map((key) => transaction.store.get(key)));
      await transaction.done;
      return new Map(found.filter((entry): entry is StoredDigest => Boolean(entry)).map((entry) => [entry.key, entry.digest]));
    },

    async putMany(entries) {
      if (entries.length === 0) {
        return;
      }
      const transaction = (await db()).transaction("digests", "readwrite");
      const cachedAt = Date.now();
      await Promise.all(entries.map(({ key, digest }) => transaction.store.put({ key, digest, cachedAt })));

      let excess = (await transaction.store.count()) - MAX_DIGESTS;
      let cursor = await transaction.store.index("byCachedAt").openCursor();
      while (cursor && (excess > 0 || cachedAt - cursor.value.cachedAt > KEEP_MS)) {
        await cursor.delete();
        excess -= 1;
        cursor = await cursor.continue();
      }
      await transaction.done;
    },

    async clear() {
      await (await db()).clear("digests");
    }
  };
}

export function createMemoryDigestCache(): DigestCache {
  const store = new Map<string, EmailDigest>();
  return {
    async getMany(keys) {
      return new Map(keys.filter((key) => store.has(key)).map((key) => [key, store.get(key)!]));
    },
    async putMany(entries) {
      entries.forEach(({ key, digest }) => store.set(key, digest));
    },
    async clear() {
      store.clear();
    }
  };
}
