import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { analyzeMessages } from "./analyzer";
import { groupThreads, indexThreads } from "./threads";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const mail = (id: string, hoursAgo: number, body: string, extra: Partial<MailMessage> = {}): MailMessage => ({
  id,
  subject: `Subject ${id}`,
  sender: "Dr. Mona Hamdy",
  receivedAt: new Date(now - hoursAgo * 36e5).toISOString(),
  preview: body,
  body,
  isRead: true,
  ...extra
});

describe("groupThreads", () => {
  const items = analyzeMessages(
    [
      mail("first", 30, "Submit assignment 3 by 18/12.", { conversationId: "c1", isRead: false }),
      mail("alone", 5, "The lab is open."),
      mail("reply", 1, "Thank you all.", { conversationId: "c1" })
    ],
    { now, timezoneOffset: 120 }
  );
  const threads = groupThreads(items);

  it("lets the newest email speak for the conversation, and keeps what the older ones asked for", () => {
    expect(threads.map((thread) => [thread.threadId, thread.id, thread.earlier.map((email) => email.id)])).toEqual([
      ["c1", "reply", ["first"]],
      ["alone", "alone", []]
    ]);
    const [thread] = threads;
    expect(thread!.isRead).toBe(false);
    expect(thread!.actionItems).toEqual(["Submit assignment 3 by 18/12"]);
    expect(thread!.deadlines.map((deadline) => deadline.dateText)).toEqual(["18/12"]);
    expect(thread!.priorityScore).toBe(items.find((item) => item.id === "first")!.priorityScore);
  });

  it("finds the conversation by any of its emails", () => {
    const index = indexThreads(threads);
    expect(index.get("first")?.id).toBe("reply");
    expect(index.get("reply")?.id).toBe("reply");
  });
});
