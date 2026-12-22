import { describe, expect, it } from "vitest";
import { countSoon, dueReminders, nextChange, reminderTimes, type Reminder } from "./reminders";

const HOUR = 36e5;
const now = Date.parse("2026-12-15T10:00:00.000Z");
const at = (hours: number) => new Date(now + hours * HOUR).toISOString();
const reminder = (id: string, hours: number, extra: Partial<Reminder> = {}): Reminder => ({ id, title: id, due: at(hours), hasTime: true, kind: "deadline", ...extra });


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
