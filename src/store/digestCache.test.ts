import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { EmailDigest } from "../ai/brief";
import { createIndexedDbDigestCache, createMemoryDigestCache } from "./digestCache";

const digest = (id: string): EmailDigest => ({ id, summary: `Summary ${id}`, actions: [], importance: "medium", fromAi: true });

describe.each([
  ["IndexedDB", () => createIndexedDbDigestCache(`digests-${Math.random()}`)],
  ["memory", () => createMemoryDigestCache()]
])("%s digest cache", (_name, create) => {
  it("stores, finds and clears digests by key", async () => {
    const cache = create();
    await cache.putMany([
      { key: "k1", digest: digest("a") },
      { key: "k2", digest: digest("b") }
    ]);

    const found = await cache.getMany(["k1", "missing", "k2"]);
    expect([...found.keys()]).toEqual(["k1", "k2"]);
    expect(found.get("k2")?.summary).toBe("Summary b");

    await cache.clear();
    expect((await cache.getMany(["k1"])).size).toBe(0);
  });
});
