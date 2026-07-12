import { describe, expect, it, vi } from "vitest";
import { analyzeMessages } from "./analyzer";

describe("analyzeMessages", () => {
  it("ranks an unread professor deadline as important", () => {
    vi.setSystemTime(new Date("2026-07-12T12:00:00Z"));
    const [message] = analyzeMessages([
      {
        id: "deadline",
        subject: "CSEN 704 assignment deadline",
        sender: "Dr. Nadia Farouk",
        senderAddress: "nadia.farouk@guc.edu.eg",
        receivedAt: "2026-07-12T08:00:00Z",
        preview: "Please submit the assignment by today at 11:59 PM.",
        isRead: false
      }
    ]);

    expect(message.senderRole).toBe("professor");
    expect(message.category).toBe("academics");
    expect(message.importanceScore).toBeGreaterThanOrEqual(80);
    expect(message.deadlines[0]?.risk).toBe("critical");
    vi.useRealTimers();
  });

  it("keeps bulk announcements below actionable academic mail", () => {
    const messages = analyzeMessages([
      {
        id: "bulk",
        subject: "Campus newsletter",
        sender: "GUC Events",
        receivedAt: "2026-06-01T08:00:00Z",
        preview: "Club booths, events, and unsubscribe information."
      },
      {
        id: "action",
        subject: "MET 501 report",
        sender: "Teaching Assistant Omar",
        receivedAt: "2026-06-01T08:00:00Z",
        preview: "Please send the report by Friday."
      }
    ]);

    expect(messages.map((message) => message.id)).toEqual(["action", "bulk"]);
  });

  it("does not surface draft messages as urgent", () => {
    const [message] = analyzeMessages([
      {
        id: "draft",
        subject: "[Draft] urgent assignment deadline today",
        sender: "Me",
        receivedAt: "2026-07-12T08:00:00Z",
        preview: "Submit today"
      }
    ]);

    expect(message.category).toBe("other");
    expect(message.importanceScore).toBeLessThan(70);
  });
});
