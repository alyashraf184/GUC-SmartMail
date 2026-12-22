import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createIndexedDbPanelStore, createMemoryPanelStore, type PanelStore } from "./panelStore";

const implementations: Array<[string, () => PanelStore]> = [
  ["IndexedDB", () => createIndexedDbPanelStore(`test-${Math.random()}`)],
  ["memory", () => createMemoryPanelStore()]
];

describe.each(implementations)("%s panel store", (_name, create) => {
  it("remembers records until they are cleared", async () => {
    const store = create();
    expect(await store.get("marks")).toBeUndefined();
    await store.set("marks", { a: { mark: "done", at: 1 } });
    await store.set("brief", { bullets: [], digests: [], generatedAt: 5, providerLabel: "Fake" });
    expect(await store.get("marks")).toEqual({ a: { mark: "done", at: 1 } });
    expect(await store.get("brief")).toMatchObject({ generatedAt: 5 });

    await store.clear();
    expect(await store.get("marks")).toBeUndefined();
    expect(await store.get("brief")).toBeUndefined();
  });
});
