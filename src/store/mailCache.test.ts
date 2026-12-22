import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { createIndexedDbMailCache, createMemoryMailCache, type MailCache } from "./mailCache";

function message(id: string, receivedAt: string, body?: string): MailMessage {
  return { id, subject: id, sender: "Sender", receivedAt, preview: "", body };
}

const implementations: Array<[string, () => MailCache]> = [
  ["IndexedDB", () => createIndexedDbMailCache(`test-${Math.random()}`)],
  ["memory", () => createMemoryMailCache()]
];

describe.each(implementations)("%s mail cache", (_name, create) => {
  it("returns only the ids it has", async () => {
    const cache = create();
    await cache.putMany([message("a", "2026-12-01T00:00:00.000Z", "Body A")]);
    const found = await cache.getMany(["a", "missing"]);

    expect([...found.keys()]).toEqual(["a"]);
    expect(found.get("a")).toEqual(message("a", "2026-12-01T00:00:00.000Z", "Body A"));
  });

  it("lists the newest messages first", async () => {
    const cache = create();
    await cache.putMany([
      message("old", "2026-11-01T00:00:00.000Z"),
      message("new", "2026-12-10T00:00:00.000Z"),
      message("mid", "2026-12-01T00:00:00.000Z")
    ]);

    expect((await cache.getRecent(2)).map((entry) => entry.id)).toEqual(["new", "mid"]);
  });

  it("forgets mail that left the inbox and mail from another semester", async () => {
    const cache = create();
    await cache.putMany([
      message("listed", "2026-12-10T00:00:00.000Z"),
      message("deleted", "2026-12-09T00:00:00.000Z"),
      message("older", "2026-11-01T00:00:00.000Z"),
      message("ancient", "2026-01-01T00:00:00.000Z")
    ]);
    await cache.prune({ listed: ["listed"], since: "2026-12-05T00:00:00.000Z", now: Date.parse("2026-12-15T00:00:00.000Z") });
    expect((await cache.getRecent(10)).map((entry) => entry.id)).toEqual(["listed", "older"]);
  });

  it("overwrites and clears", async () => {
    const cache = create();
    await cache.putMany([message("a", "2026-12-01T00:00:00.000Z", "v1")]);
    await cache.putMany([message("a", "2026-12-01T00:00:00.000Z", "v2")]);
    expect((await cache.getMany(["a"])).get("a")?.body).toBe("v2");

    await cache.clear();
    expect((await cache.getMany(["a"])).size).toBe(0);
  });
});
