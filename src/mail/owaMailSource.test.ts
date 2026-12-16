import { describe, expect, it } from "vitest";
import { OwaMailSource } from "./owaMailSource";
import type { OwaTransport } from "./owaTransport";

type Call = { action: string; payload: any };

function fakeItem(index: number, extra: Record<string, unknown> = {}) {
  return {
    ItemId: { Id: `id-${index}`, ChangeKey: `ck-${index}` },
    Subject: `Mail ${index}`,
    DateTimeReceived: new Date(Date.UTC(2026, 11, 15) - index * 60_000).toISOString(),
    IsRead: index % 2 === 0,
    From: { Mailbox: { Name: `Sender ${index}`, EmailAddress: `s${index}@guc.edu.eg` } },
    ...extra
  };
}

/** Simulates a mailbox of `total` items served by FindItem/GetItem. */
function fakeMailbox(total: number, options: { drafts?: number[] } = {}) {
  const calls: Call[] = [];
  const transport: OwaTransport = async (action, payloadJson) => {
    const payload = JSON.parse(payloadJson);
    calls.push({ action, payload });

    if (action === "FindItem") {
      const { Offset, MaxEntriesReturned } = payload.Body.Paging;
      const end = Math.min(total, Offset + MaxEntriesReturned);
      const items = [];
      for (let index = Offset; index < end; index += 1) {
        items.push(fakeItem(index, options.drafts?.includes(index) ? { IsDraft: true } : {}));
      }
      const body = {
        Body: {
          ResponseMessages: {
            Items: [
              {
                ResponseClass: "Success",
                RootFolder: { Items: items, IndexedPagingOffset: end, TotalItemsInView: total, IncludesLastItemInRange: end >= total }
              }
            ]
          }
        }
      };
      return { status: 200, ok: true, loginRequired: false, hasCanary: true, text: JSON.stringify(body) };
    }

    const ids: string[] = payload.Body.ItemIds.map((item: { Id: string }) => item.Id);
    const messages = ids.map((id) => ({
      ResponseClass: "Success",
      Items: [{ ...fakeItem(Number(id.split("-")[1])), Body: { BodyType: "Text", Value: `Body of ${id}` } }]
    }));
    return { status: 200, ok: true, loginRequired: false, hasCanary: true, text: JSON.stringify({ Body: { ResponseMessages: { Items: messages } } }) };
  };

  return { transport, calls };
}

describe("OwaMailSource.listRecent", () => {
  it("fetches the newest N headers in a single request", async () => {
    const { transport, calls } = fakeMailbox(500);
    const messages = await new OwaMailSource(transport).listRecent({ limit: 25 });

    expect(calls).toHaveLength(1);
    expect(messages).toHaveLength(25);
    expect(messages[0]?.id).toBe("id-0");
    expect(messages[0]?.receivedAt).toBe("2026-12-15T00:00:00.000Z");
  });

  it("pages past the per-request cap", async () => {
    const { transport, calls } = fakeMailbox(500);
    const messages = await new OwaMailSource(transport).listRecent({ limit: 250 });

    expect(calls.map((call) => call.payload.Body.Paging.Offset)).toEqual([0, 100, 200]);
    expect(messages).toHaveLength(250);
    expect(new Set(messages.map((message) => message.id)).size).toBe(250);
  });

  it("stops at the end of a small mailbox", async () => {
    const { transport, calls } = fakeMailbox(7);
    const messages = await new OwaMailSource(transport).listRecent({ limit: 100 });

    expect(calls).toHaveLength(1);
    expect(messages).toHaveLength(7);
  });

  it("skips drafts", async () => {
    const { transport } = fakeMailbox(5, { drafts: [1, 3] });
    const messages = await new OwaMailSource(transport).listRecent({ limit: 5 });
    expect(messages.map((message) => message.id)).toEqual(["id-0", "id-2", "id-4"]);
  });

  it("can be cancelled", async () => {
    const { transport } = fakeMailbox(500);
    const controller = new AbortController();
    controller.abort();
    await expect(new OwaMailSource(transport).listRecent({ limit: 25, signal: controller.signal })).rejects.toThrow();
  });
});

describe("OwaMailSource.getBodies", () => {
  it("fetches bodies in batches of 20 and reports progress", async () => {
    const { transport, calls } = fakeMailbox(100);
    const progress: number[] = [];
    const ids = Array.from({ length: 45 }, (_, index) => `id-${index}`);
    const bodies = await new OwaMailSource(transport).getBodies(ids, { onBatch: (done) => progress.push(done) });

    expect(calls.map((call) => call.payload.Body.ItemIds.length)).toEqual([20, 20, 5]);
    expect(progress).toEqual([20, 40, 45]);
    expect(bodies.get("id-44")?.body).toBe("Body of id-44");
  });
});
