import type { MailCategory, MailDeadline } from "../types";

export const categoryLabels: Record<MailCategory, string> = {
  academics: "Academics",
  extracurriculars: "Activities",
  languageCenters: "Language centers",
  internships: "Internships",
  other: "Other"
};

export type DueBucket = "Overdue" | "Today" | "Tomorrow" | "This week" | "Later";

/** Calendar-day difference between two instants in the given (or local) time zone. */
export function calendarDayDiff(from: number, to: number, timeZone?: string) {
  return Math.round((dayNumber(to, timeZone) - dayNumber(from, timeZone)) / 864e5);
}

function dayNumber(instant: number, timeZone?: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"));
}

/** "2:05 PM", as GUC emails write times. */
export function formatTime(instant: number, timeZone?: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(instant);
}

/** "2:05 PM" today, "Yesterday", "Mon" this week, else "14 Dec". */
export function formatReceived(iso: string, now: number, timeZone?: string) {
  const time = Date.parse(iso);
  if (Number.isNaN(time) || time <= 0) {
    return "Unknown date";
  }
  const days = calendarDayDiff(time, now, timeZone);
  if (days <= 0) {
    return formatTime(time, timeZone);
  }
  if (days === 1) {
    return "Yesterday";
  }
  if (days < 7) {
    return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short" }).format(time);
  }
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(time);
}

/** "Sat 19 Dec, 11:59 PM", or "Thu 17 Dec, end of day" when the email gave only a day. */
export function formatDue(deadline: Pick<MailDeadline, "due" | "hasTime" | "kind">, timeZone?: string) {
  const time = Date.parse(deadline.due ?? "");
  if (Number.isNaN(time)) {
    return "";
  }
  const day = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(time);
  if (deadline.hasTime) {
    return `${day}, ${formatTime(time, timeZone)}`;
  }
  return deadline.kind === "deadline" ? `${day}, end of day` : day;
}

/** "today, 11:59 PM", "tomorrow", "Fri 25 Dec, 12:00 PM": a date and how close it is, in few words. */
export function shortDue(deadline: Pick<MailDeadline, "due" | "hasTime">, now: number, timeZone?: string) {
  const time = Date.parse(deadline.due ?? "");
  const days = calendarDayDiff(now, time, timeZone);
  const day = days === 0 ? "today" : days === 1 ? "tomorrow" : new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(time);
  return deadline.hasTime ? `${day}, ${formatTime(time, timeZone)}` : day;
}

/** "in 3 hours", "tomorrow", "in 4 days", "2 days ago". */
export function relativeDue(due: string, now: number, timeZone?: string) {
  const time = Date.parse(due);
  if (Number.isNaN(time)) {
    return "";
  }
  const hours = (time - now) / 36e5;
  if (hours < 0) {
    const daysAgo = calendarDayDiff(time, now, timeZone);
    return daysAgo <= 0 ? "earlier today" : daysAgo === 1 ? "yesterday" : `${daysAgo} days ago`;
  }
  if (hours < 1) {
    return "within the hour";
  }
  const days = calendarDayDiff(now, time, timeZone);
  if (days === 0) {
    return `in ${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"}`;
  }
  if (days === 1) {
    return "tomorrow";
  }
  if (days < 14) {
    return `in ${days} days`;
  }
  return `in ${Math.round(days / 7)} weeks`;
}

/** `relativeDue` for a date read from an email: a day with no time is "today", not "in 3 hours". */
export function relativeWhen(deadline: Pick<MailDeadline, "due" | "hasTime" | "kind">, now: number, timeZone?: string) {
  const time = Date.parse(deadline.due ?? "");
  if (!Number.isNaN(time) && !deadline.hasTime && calendarDayDiff(now, time, timeZone) === 0) {
    return "today";
  }
  if (deadline.kind === "event" && time < now && now - time <= 36e5) {
    return "now";
  }
  return relativeDue(deadline.due ?? "", now, timeZone);
}

/** "2:05 PM", "yesterday, 2:05 PM", "Thu 10 Dec": a past moment inside a sentence. */
export function formatMoment(at: number, now: number, timeZone?: string) {
  const days = calendarDayDiff(at, now, timeZone);
  if (days <= 0) {
    return formatTime(at, timeZone);
  }
  if (days === 1) {
    return `yesterday, ${formatTime(at, timeZone)}`;
  }
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(at);
}

export function dueBucket(due: string, now: number, timeZone?: string): DueBucket {
  const time = Date.parse(due);
  if (time < now) {
    return "Overdue";
  }
  const days = calendarDayDiff(now, time, timeZone);
  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Tomorrow";
  }
  return days < 7 ? "This week" : "Later";
}

export function formatAgo(at: number | undefined, now: number) {
  if (!at) {
    return "never";
  }
  const minutes = Math.round((now - at) / 60000);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}
