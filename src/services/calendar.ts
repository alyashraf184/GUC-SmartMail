/** One date for a calendar app. */
export type CalendarEntry = {
  /** Stays the same for the same date of the same email, so importing twice updates instead of duplicating. */
  uid: string;
  kind: "deadline" | "event";
  title: string;
  /** ISO date. */
  due: string;
  /** False when the email named only a day: it becomes an all-day entry. */
  hasTime: boolean;
  description: string;
};

const MINUTE = 60_000;

/** Builds an .ics file (RFC 5545), the format every calendar app can import. */
export function toIcs(entries: CalendarEntry[], now: number, timeZone?: string) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GUC SmartMail//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...entries.flatMap((entry) => toEvent(entry, now, timeZone)), "END:VCALENDAR"];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

function toEvent(entry: CalendarEntry, now: number, timeZone?: string) {
  const isDeadline = entry.kind === "deadline";
  const due = Date.parse(entry.due);
  const times = entry.hasTime
    ? // A deadline is a half hour that ends when it is due; an event is an hour that starts then.
      [`DTSTART:${utc(isDeadline ? due - 30 * MINUTE : due)}`, `DTEND:${utc(isDeadline ? due : due + 60 * MINUTE)}`]
    : [`DTSTART;VALUE=DATE:${day(due, timeZone)}`, `DTEND;VALUE=DATE:${day(due, timeZone, 1)}`];
  // The day before for something to hand in; an hour before for something to attend. All-day: 9 AM the day before.
  const alarm = !entry.hasTime ? "-PT15H" : isDeadline ? "-P1D" : "-PT1H";
  return [
    "BEGIN:VEVENT",
    `UID:${entry.uid}@guc-smartmail`,
    `DTSTAMP:${utc(now)}`,
    ...times,
    `SUMMARY:${escape(isDeadline ? `Due: ${entry.title}` : entry.title)}`,
    `DESCRIPTION:${escape(entry.description)}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(entry.title)}`,
    `TRIGGER:${alarm}`,
    "END:VALARM",
    "END:VEVENT"
  ];
}

function utc(at: number) {
  return new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

function day(at: number, timeZone?: string, plus = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day") + plus)).toISOString().slice(0, 10).replaceAll("-", "");
}

/** Email text goes in as plain text: without this, a crafted subject could add its own calendar lines. */
function escape(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/[;,]/g, (mark) => `\\${mark}`)
    .replace(/\r\n|\r|\n|\u2028|\u2029/g, "\\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

/** Lines are at most 75 bytes; longer ones continue on the next line after a space. Never splits a character. */
function fold(line: string) {
  const encoder = new TextEncoder();
  let result = "";
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += character;
    size += bytes;
  }
  return result;
}
