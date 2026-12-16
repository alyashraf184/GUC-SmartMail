import { describe, expect, it } from "vitest";
import { analyzeMessages } from "../services/analyzer";
import { createMemoryMailCache } from "../store/mailCache";
import liveFindItem from "./__fixtures__/liveFindItem.json";
import liveGetItem from "./__fixtures__/liveGetItem.json";
import { OwaMailSource } from "./owaMailSource";
import type { OwaTransport } from "./owaTransport";
import { syncRecentMail } from "./sync";

/** Serves responses shaped exactly like GUC's server, through the real source, sync and ranking code. */
const transport: OwaTransport = async (action) => ({
  status: 200,
  ok: true,
  loginRequired: false,
  hasCanary: true,
  text: JSON.stringify(action === "FindItem" ? liveFindItem : liveGetItem)
});

describe("GUC server response shape", () => {
  it("syncs and ranks mail end to end", async () => {
    const messages = await syncRecentMail(new OwaMailSource(transport), createMemoryMailCache(), { limit: 25 });

    expect(messages.map((message) => [message.id, message.receivedAt, message.isRead, message.importance])).toEqual([
      ["live-1", "2026-12-15T17:49:02.000Z", false, "High"],
      ["live-2", "2026-12-14T12:18:25.000Z", true, "Normal"]
    ]);
    expect(messages[0]).toMatchObject({
      sender: "Sender 1",
      senderAddress: "sender1@example.edu",
      conversationId: "conv-1",
      webLink: "https://mail.guc.edu.eg/owa/?ItemID=live-1&exvsurl=1&viewmodel=ReadMessageItem"
    });
    expect(messages[0]?.body).toContain("The project deadline is 18/12 at 11:59 PM.");

    const [top] = analyzeMessages(messages, { now: Date.parse("2026-12-15T18:00:00Z"), timezoneOffset: 120 });
    expect(top?.id).toBe("live-1");
    expect(top?.deadlines[0]).toMatchObject({ kind: "deadline", due: "2026-12-18T21:59:00.000Z" });
  });
});
