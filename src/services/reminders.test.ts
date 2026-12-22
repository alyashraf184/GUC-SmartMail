import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { collectDatedEntries } from "../ui/deadlineList";
import { analyzeMessages } from "./analyzer";
import { withMarks } from "./marks";
import { countSoon, dueReminders, nextChange, planReminders, reminderTimes, type Reminder } from "./reminders";
import { groupThreads } from "./threads";
import { buildTodos, tickChanges } from "./todos";

const HOUR = 36e5;
const now = Date.parse("2026-12-15T10:00:00.000Z");
const at = (hours: number) => new Date(now + hours * HOUR).toISOString();
const reminder = (id: string, hours: number, extra: Partial<Reminder> = {}): Reminder => ({ id, title: id, due: at(hours), hasTime: true, kind: "deadline", ...extra });

describe("planReminders", () => {
  const mail = (id: string, subject: string, body: string, sender = "Dr. Mona Hamdy"): MailMessage => ({ id, subject, sender, body, preview: body, receivedAt: at(-3) });
  const items = analyzeMessages(
    [mail("lab", "CSEN 704 Lab 5", "Submit Lab 5 by 18/12 at 10 PM."), mail("fair", "Club booths", "Our club event is on 17/12 at 1 PM.", "GUC Events")],
    { now }
  );
  const entries = collectDatedEntries(items, now).flatMap((group) => group.entries);

  it("covers what matters, until it is ticked off", () => {
    const todos = buildTodos(groupThreads(items), new Map(), {}, now);
    expect(planReminders(entries, todos).map((entry) => entry.title)).toEqual(["CSEN 704 Lab 5"]);
    const done = buildTodos(groupThreads(items), new Map(), withMarks({}, tickChanges(todos[0]!, todos), now), now);
    expect(planReminders(entries, done)).toEqual([]);
  });
});

describe("reminder times", () => {
  it("reminds a day and three hours before a deadline, and an hour before an event", () => {
    expect(reminderTimes(reminder("a", 48))).toEqual([now + 24 * HOUR, now + 45 * HOUR]);
    expect(reminderTimes(reminder("a", 48, { kind: "event" }))).toEqual([now + 47 * HOUR]);
  });

  it("reminds at 9 in the morning when there is no time", () => {
    const due = new Date(2026, 11, 18, 23, 59).toISOString();
    expect(reminderTimes({ due, hasTime: false, kind: "deadline" })).toEqual([new Date(2026, 11, 17, 9).getTime(), new Date(2026, 11, 18, 9).getTime()]);
  });

  it("shows each reminder once, and not for something that is over", () => {
    const list = [reminder("a", 24 + 1)];
    expect(dueReminders(list, now, now + 0.5 * HOUR)).toEqual([]);
    expect(dueReminders(list, now, now + 1 * HOUR)).toHaveLength(1);
    expect(dueReminders(list, now + 1 * HOUR, now + 2 * HOUR)).toEqual([]);
    expect(dueReminders(list, now, now + 30 * HOUR)).toEqual([]);
  });

  it("catches up after the computer was off, but not on old news", () => {
    expect(dueReminders([reminder("a", 24 - 5)], 0, now)).toHaveLength(1);
    expect(dueReminders([reminder("a", 24 - 15)], 0, now)).toEqual([]);
  });
});

describe("the toolbar number", () => {
  it("counts the next 24 hours and knows when that changes", () => {
    const list = [reminder("a", 5), reminder("b", 23), reminder("c", 30), reminder("over", -1)];
    expect(countSoon(list, now)).toBe(2);
    expect(nextChange(list, now)).toBe(now + 2 * HOUR);
    expect(nextChange([reminder("over", -1)], now)).toBeUndefined();
  });
});
