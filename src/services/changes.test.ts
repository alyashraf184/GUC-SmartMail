import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { analyzeMessages } from "./analyzer";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const options = { now, timezoneOffset: 120 };

const mail = (id: string, hoursAgo: number, subject: string, body: string, sender = "Dr. Mona Hamdy"): MailMessage => ({
  id,
  subject,
  sender,
  receivedAt: new Date(now - hoursAgo * 36e5).toISOString(),
  preview: body.slice(0, 100),
  body
});

function read(...messages: MailMessage[]) {
  const items = analyzeMessages(messages, options);
  return Object.fromEntries(items.map((item) => [item.id, item]));
}

/** Dates that would still be listed. */
const live = (item?: { deadlines: Array<{ due?: string; risk: string }> }) => item?.deadlines.filter((date) => date.risk !== "none").map((date) => date.due);

describe("settleChanges", () => {
  it("replaces the old date of a postponed quiz", () => {
    const { old, next } = read(
      mail("old", 48, "CSEN 704 Quiz 2", "Quiz 2 will be held on Thursday 17 December at 10 AM."),
      mail("next", 2, "CSEN 704 Quiz 2 postponed", "Quiz 2 is postponed to Monday 21 December at 10 AM.")
    );
    expect(live(old)).toEqual([]);
    expect(live(next)).toEqual(["2026-12-21T08:00:00.000Z"]);
    expect(next?.change).toMatchObject({ kind: "postponed", next: { due: "2026-12-21T08:00:00.000Z" }, previous: { due: "2026-12-17T08:00:00.000Z" } });
    expect(old?.change).toBeUndefined();
  });

  it("doesn't bring the old date back when the student removes the new one", () => {
    const messages = [mail("old", 48, "CSEN 704 Quiz 2", "Quiz 2 will be held on Thursday 17 December at 10 AM."), mail("next", 2, "CSEN 704 Quiz 2 postponed", "Quiz 2 is postponed to Monday 21 December at 10 AM.")];
    const items = analyzeMessages(messages, { ...options, isDismissed: (id) => id === "next" });
    expect(items.flatMap((item) => live(item))).toEqual([]);
    expect(items.find((item) => item.id === "next")?.change).toMatchObject({ kind: "postponed" });
    expect(items.find((item) => item.id === "next")?.change?.next).toBeUndefined();
  });

  it("leaves other quizzes, other courses and newer mail alone", () => {
    const { q3, other, later } = read(
      mail("q3", 48, "CSEN 704 Quiz 3", "Quiz 3 will be held on Thursday 17 December at 10 AM."),
      mail("other", 40, "DMET 502 Quiz 2", "Quiz 2 will be held on Thursday 17 December at 12 PM."),
      mail("change", 20, "CSEN 704 Quiz 2 postponed", "Quiz 2 is postponed to Monday 21 December at 10 AM."),
      mail("later", 1, "CSEN 704 Quiz 2", "Quiz 2 is on Tuesday 22 December at 10 AM.")
    );
    expect(live(q3)).toHaveLength(1);
    expect(live(other)).toHaveLength(1);
    expect(live(later)).toHaveLength(1);
  });

  it("removes cancelled events, but only on the cancelled day", () => {
    const { lectures, change } = read(
      mail("lectures", 48, "CSEN 704 lectures", "There is a lecture on Thursday 17 December at 10 AM. The next lecture is on Sunday 20 December at 10 AM."),
      mail("change", 2, "CSEN 704", "The lecture on Thursday 17 December is cancelled.")
    );
    expect(live(lectures)).toEqual(["2026-12-20T08:00:00.000Z"]);
    expect(live(change)).toEqual([]);
    expect(change?.change).toMatchObject({ kind: "cancelled" });
  });

  it("notes a new room without dropping the date", () => {
    const { old, room } = read(
      mail("old", 48, "CSEN 704 Lecture", "The lecture is on Wednesday 16 December at 10 AM in C7."),
      mail("room", 2, "CSEN 704 Lecture moved to H14", "Wednesday's lecture will be held in H14 instead of C7.")
    );
    expect(live(old)).toEqual(["2026-12-16T08:00:00.000Z"]);
    expect(room?.change?.kind).toBe("moved");
  });

  it("follows an extended deadline", () => {
    const { old, ext } = read(
      mail("old", 100, "DMET 502 Assignment 3", "Submit assignment 3 by 16/12."),
      mail("ext", 2, "DMET 502 Assignment 3", "The deadline of assignment 3 has been extended to 19/12.")
    );
    expect(live(old)).toEqual([]);
    expect(ext?.change).toMatchObject({ kind: "extended", next: { due: "2026-12-19T21:59:00.000Z" } });
  });

  it("ignores changes that are not happening", () => {
    const items = read(
      mail("a", 1, "Assignment 3", "The deadline will not be extended."),
      mail("b", 1, "Quiz policy", "If a quiz is cancelled you will get an email."),
      mail("c", 1, "Password", "Your password was changed."),
      mail("d", 1, "Welcome", "We are happy to have you in this lecture.")
    );
    Object.values(items).forEach((item) => expect(item.change).toBeUndefined());
  });
});
