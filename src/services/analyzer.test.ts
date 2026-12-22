import { describe, expect, it } from "vitest";
import { analyzeMessages } from "./analyzer";
import type { SmartMailItem } from "../types";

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
    expect(message?.urgencyScore).toBeGreaterThanOrEqual(80);
    expect(message?.reasons).toContain("due within a day");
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
    expect(message?.reasons).not.toContain("has a deadline");
    expect(message?.urgencyScore).toBeLessThan(20);
  });
});

describe("sender signals", () => {
  const analyze = (sender: string) =>
    analyzeMessages([{ id: sender, subject: "Hello", sender, receivedAt: "2026-07-01T08:00:00Z", preview: "Hello there." }], options)[0];

  it("does not treat words containing 'ta' or 'prof' as academic senders", () => {
    expect(analyze("Meta Careers")?.reasons).not.toContain("academic sender");
    expect(analyze("LinkedIn Profile Alerts")?.reasons).not.toContain("academic sender");
    expect(analyze("Data Science Club")?.senderRole).not.toBe("ta");
  });

  it("recognizes professors and TAs, including 'Eng.'", () => {
    expect(analyze("Dr. Ali Hassan")?.senderRole).toBe("professor");
    expect(analyze("Prof. Mona Adel")?.senderRole).toBe("professor");
    expect(analyze("Eng. Omar Tarek")?.senderRole).toBe("ta");
    expect(analyze("TA Omar")?.senderRole).toBe("ta");
  });

  it("does not mistake administrative assistants for TAs", () => {
    expect(analyze("Assistant Registrar Office")?.senderRole).toBe("administration");
  });
});

describe("action items", () => {
  const actions = (subject: string, body: string) =>
    analyzeMessages([{ id: "a", subject, sender: "Dr. Mona Hamdy", receivedAt: "2026-07-12T08:00:00Z", preview: body, body }], options)[0]?.actionItems;

  it("takes whole requests from the body, without the sender's name", () => {
    expect(actions("Lab form", "Dear all,\n\nPlease submit the lab form to Dr. Ali by Sunday. Upload a single PDF.\n\nDr. Mona")).toEqual([
      "Submit the lab form to Dr. Ali by Sunday",
      "Upload a single PDF"
    ]);
  });

  it("uses the subject only when the body asks for nothing", () => {
    expect(actions("Please submit the lab form", "Dear all,\n\nBring your ID.")).toEqual(["Submit the lab form"]);
  });
});

describe("importance vs urgency", () => {
  it("separates who it's from and how soon it's due", () => {
    const [urgentButMinor, importantButLater] = [
      {
        id: "club",
        subject: "Volunteer form",
        sender: "Robotics Club",
        receivedAt: "2026-07-12T09:00:00Z",
        preview: "Register for the volunteer slot by tomorrow at 9am.",
        isRead: false
      },
      {
        id: "prof",
        subject: "CSEN 704 project guidelines",
        sender: "Dr. Nadia Farouk",
        receivedAt: "2026-07-12T09:00:00Z",
        preview: "Please read the project guidelines and submit your proposal by 30/07.",
        isRead: true
      }
    ].map((message) => analyzeMessages([message], options)[0]!) as [SmartMailItem, SmartMailItem];

    expect(urgentButMinor.urgencyScore).toBeGreaterThan(importantButLater.urgencyScore);
    expect(importantButLater.importanceScore).toBeGreaterThan(urgentButMinor.importanceScore);
    expect(importantButLater.priorityScore).toBeGreaterThan(urgentButMinor.priorityScore);
  });
});

describe("course detection", () => {
  const courses = (preview: string) =>
    analyzeMessages([{ id: "c", subject: "Info", sender: "Registrar", receivedAt: "2026-07-01T08:00:00Z", preview }], options)[0]?.courses;

  it("finds GUC course codes in any spacing", () => {
    expect(courses("Grades for CSEN 704, DMET502 and MATH-103 are out.")).toEqual(["CSEN 704", "DMET 502", "MATH 103"]);
  });

  it("ignores semesters, rooms and years", () => {
    expect(courses("Registration for FALL 2026 is in ROOM 204, see PAGE 12 of the 2026 guide.")).toEqual([]);
  });
});

describe("user profile", () => {
  const mail = (id: string, sender: string, preview: string) => ({ id, subject: "Update", sender, receivedAt: "2026-07-12T09:00:00Z", preview, isRead: true });
  const profile = { courses: ["csen704"], vipSenders: ["mona.adel@"], mutedSenders: ["Robotics Club"], ignoredSenders: [], ignoreMusic: false };

  it("boosts the user's own courses", () => {
    const [mine, other] = ["CSEN 704 lab moved.", "PHYS 101 lab moved."].map(
      (preview, index) => analyzeMessages([mail(`m${index}`, "Registrar", preview)], { ...options, profile })[0]!
    ) as [SmartMailItem, SmartMailItem];
    expect(mine.reasons[0]).toBe("your course");
    expect(mine.importanceScore).toBeGreaterThan(other.importanceScore);
  });

  it("ranks VIP senders up and muted senders down", () => {
    const vip = analyzeMessages([{ ...mail("v", "Mona Adel", "Hello."), senderAddress: "mona.adel@guc.edu.eg" }], { ...options, profile })[0]!;
    const muted = analyzeMessages([mail("x", "Robotics Club", "Register by tomorrow at 9am.")], { ...options, profile })[0]!;
    expect(vip.reasons[0]).toBe("VIP sender");
    expect(muted.reasons[0]).toBe("muted sender");
    expect(vip.priorityScore).toBeGreaterThan(muted.priorityScore);
    expect(muted.priorityScore).toBeLessThan(15);
  });
});
