import { describe, expect, it } from "vitest";
import { toIcs, type CalendarEntry } from "./calendar";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const entry = (extra: Partial<CalendarEntry> = {}): CalendarEntry => ({
  uid: "abc",
  kind: "deadline",
  title: "CSEN 704 Assignment 3",
  due: "2026-12-18T21:59:00.000Z",
  hasTime: true,
  description: "From Dr. Mona Hamdy",
  ...extra
});
const lines = (...entries: CalendarEntry[]) => toIcs(entries, now, "Africa/Cairo").split("\r\n");

describe("toIcs", () => {
  it("writes a timed deadline that ends when it is due, with an alarm the day before", () => {
    const result = lines(entry());
    expect(result[0]).toBe("BEGIN:VCALENDAR");
    expect(result).toEqual(
      expect.arrayContaining(["UID:abc@guc-smartmail", "DTSTAMP:20261215T100000Z", "DTSTART:20261218T212900Z", "DTEND:20261218T215900Z", "SUMMARY:Due: CSEN 704 Assignment 3", "TRIGGER:-P1D"])
    );
    expect(result.at(-1)).toBe("");
  });

  it("writes a day without a time as an all-day entry in local time", () => {
    // 22:30 UTC is already the next day in Cairo.
    expect(lines(entry({ kind: "event", hasTime: false, due: "2026-12-31T22:30:00.000Z" }))).toEqual(
      expect.arrayContaining(["DTSTART;VALUE=DATE:20270101", "DTEND;VALUE=DATE:20270102", "SUMMARY:CSEN 704 Assignment 3"])
    );
  });

  it("can't be tricked into extra calendar lines by an email", () => {
    const text = lines(entry({ title: "Quiz\r\nEND:VEVENT\nBEGIN:VEVENT; a, b\\c", description: "x\u2028ATTACH:http://evil" })).join("\r\n").replace(/\r\n /g, "");
    expect(text.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1);
    expect(text).not.toMatch(/^ATTACH/m);
    expect(text).toContain("SUMMARY:Due: Quiz\\nEND:VEVENT\\nBEGIN:VEVENT\\; a\\, b\\\\c");
  });

  it("folds long lines at 75 bytes without splitting Arabic letters", () => {
    const title = "تسليم المشروع النهائي لمادة هندسة البرمجيات ".repeat(4).trim();
    const result = lines(entry({ title }));
    result.forEach((line) => expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75));
    expect(result.join("\r\n").replace(/\r\n /g, "")).toContain(`SUMMARY:Due: ${title}`);
  });
});
