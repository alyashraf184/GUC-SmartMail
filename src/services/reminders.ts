import type { DatedEntry } from "./comingUp";

/** The little the background script needs to know about a date. Kept short: it is the only email text it ever holds. */
export type Reminder = {
  id: string;
  title: string;
  due: string;
  hasTime: boolean;
  kind: "deadline" | "event";
};

const HOUR = 36e5;
const DAY = 24 * HOUR;
/** A reminder this late (the computer was off) is still worth showing if the date is ahead. */
const LATE_MS = 12 * HOUR;

export function toReminders(entries: DatedEntry[]): Reminder[] {
  return entries.map(({ item, deadline }) => ({
    id: `${item.id}|${deadline.kind}|${deadline.due}`,
    title: item.subject.slice(0, 120),
    due: deadline.due,
    hasTime: deadline.hasTime === true,
    kind: deadline.kind ?? "deadline"
  }));
}

/** When to remind: a day and three hours before a deadline, an hour before an event, 9 AM for days without a time. */
export function reminderTimes({ due, hasTime, kind }: Pick<Reminder, "due" | "hasTime" | "kind">): number[] {
  const at = Date.parse(due);
  if (hasTime) {
    return kind === "deadline" ? [at - DAY, at - 3 * HOUR] : [at - HOUR];
  }
  const morning = new Date(at).setHours(9, 0, 0, 0);
  return kind === "deadline" ? [new Date(morning).setDate(new Date(morning).getDate() - 1), morning] : [morning];
}

/** Reminders whose moment came after `since`, once each. */
export function dueReminders(reminders: Reminder[], since: number, now: number): Reminder[] {
  const from = Math.max(since, now - LATE_MS);
  return reminders.filter((reminder) => Date.parse(reminder.due) > now && reminderTimes(reminder).some((time) => time > from && time <= now));
}

/** Things due or happening in the next 24 hours: the number on the toolbar button. */
export function countSoon(reminders: Reminder[], now: number) {
  return reminders.filter(({ due }) => Date.parse(due) > now && Date.parse(due) - now <= DAY).length;
}

/** The next moment a reminder or the number on the button changes. */
export function nextChange(reminders: Reminder[], now: number): number | undefined {
  const moments = reminders.flatMap((reminder) => [...reminderTimes(reminder), Date.parse(reminder.due) - DAY, Date.parse(reminder.due)]).filter((time) => time > now);
  return moments.length > 0 ? Math.min(...moments) : undefined;
}
