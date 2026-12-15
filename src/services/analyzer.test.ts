import { describe, expect, it } from "vitest";
import { analyzeMessages } from "./analyzer";

const options = { now: Date.parse("2026-07-12T12:00:00Z"), timezoneOffset: 180 };

describe("analyzeMessages", () => {
  it("ranks an unread professor deadline as important", () => {
    const [message] = analyzeMessages(
      [
        {
          id: "deadline",
          subject: "CSEN 704 assignment deadline",
          sender: "Dr. Nadia Farouk",
          senderAddress: "nadia.farouk@guc.edu.eg",
          receivedAt: "2026-07-12T08:00:00Z",
          preview: "Please submit the assignment by today at 11:59 PM.",
          isRead: false
        }
      ],
      options
    );

    expect(message?.senderRole).toBe("professor");
    expect(message?.category).toBe("academics");
    expect(message?.importanceScore).toBeGreaterThanOrEqual(80);
    expect(message?.deadlines[0]).toMatchObject({ kind: "deadline", risk: "critical", due: "2026-07-12T20:59:00.000Z" });
  });

  it("keeps bulk announcements below actionable academic mail", () => {
    const messages = analyzeMessages(
      [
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
      ],
      options
    );

    expect(messages.map((message) => message.id)).toEqual(["action", "bulk"]);
  });

  it("does not surface draft messages as urgent", () => {
    const [message] = analyzeMessages(
      [
        {
          id: "draft",
          subject: "[Draft] urgent assignment deadline today",
          sender: "Me",
          receivedAt: "2026-07-12T08:00:00Z",
          preview: "Submit today"
        }
      ],
      options
    );

    expect(message?.category).toBe("other");
  });

  it("does not boost an old 'due tomorrow' email", () => {
    const [message] = analyzeMessages(
      [{ id: "old", subject: "Lab 3", sender: "Course Staff", receivedAt: "2026-06-01T08:00:00Z", preview: "Submit lab 3 by tomorrow." }],
      options
    );

    expect(message?.deadlines[0]?.risk).toBe("none");
    expect(message?.reasons).not.toContain("deadline language");
  });
});
