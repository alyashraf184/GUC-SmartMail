import { describe, expect, it } from "vitest";
import { createMemoryMailCache } from "../store/mailCache";
import type { MailMessage } from "../types";
import type { MailSource } from "./mailSource";
import { syncRecentMail, type SyncProgress } from "./sync";

function header(id: string, isRead: boolean): MailMessage {
  return { id, changeKey: `${id}-${isRead}`, subject: id, sender: "S", receivedAt: "2026-12-15T00:00:00.000Z", preview: "", isRead };
}

function fakeSource(headers: MailMessage[]) {
  const bodyRequests: string[][] = [];
  const source: MailSource = {
    async listRecent() {
      return headers;
    },
    async getBodies(ids, options) {
      bodyRequests.push(ids);
      options?.onBatch?.(ids.length, ids.length);
      return new Map(ids.map((id) => [id, { ...header(id, false), body: `Body ${id}`, preview: `Preview ${id}` }]));
    }
  };
  return { source, bodyRequests };
}

describe("syncRecentMail", () => {
  it("fetches bodies only for messages it has not seen", async () => {
    const cache = createMemoryMailCache();
    const first = fakeSource([header("a", false), header("b", false)]);
    await syncRecentMail(first.source, cache, { limit: 2 });

    const second = fakeSource([header("c", false), header("a", true), header("b", false)]);
    const progress: SyncProgress[] = [];
    const messages = await syncRecentMail(second.source, cache, { limit: 3, onProgress: (event) => progress.push(event) });

    expect(second.bodyRequests).toEqual([["c"]]);
    expect(messages.map((message) => message.body)).toEqual(["Body c", "Body a", "Body b"]);
    expect(progress[progress.length - 1]).toEqual({ phase: "done", fetched: 1, fromCache: 2 });
  });

  it("keeps the fresh read state over the cached one", async () => {
    const cache = createMemoryMailCache();
    await syncRecentMail(fakeSource([header("a", false)]).source, cache, { limit: 1 });
    const [message] = await syncRecentMail(fakeSource([header("a", true)]).source, cache, { limit: 1 });

    expect(message?.isRead).toBe(true);
    expect(message?.changeKey).toBe("a-true");
    expect(message?.preview).toBe("Preview a");
  });

  it("keeps header fields from the listing when the body fetch lacks them", async () => {
    const listed = { ...header("a", false), receivedAt: "2026-12-14T09:30:00.000Z", importance: "High" as const, senderAddress: "dr@guc.edu.eg" };
    const source: MailSource = {
      async listRecent() {
        return [listed];
      },
      async getBodies(ids) {
        // Like GetItem with the Default shape: a body, but an epoch date and no importance.
        return new Map(ids.map((id) => [id, { id, subject: id, sender: "S", receivedAt: new Date(0).toISOString(), preview: "", body: "Body" }]));
      }
    };

    const [message] = await syncRecentMail(source, createMemoryMailCache(), { limit: 1 });
    expect(message).toMatchObject({ receivedAt: "2026-12-14T09:30:00.000Z", importance: "High", senderAddress: "dr@guc.edu.eg", body: "Body" });
  });
});
