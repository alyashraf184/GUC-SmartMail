import { describe, expect, it } from "vitest";
import { dueBucket, formatAgo, formatDue, formatMoment, formatReceived, relativeDue, relativeWhen, shortDue } from "./format";

const tz = "Africa/Cairo";
const now = Date.parse("2026-12-15T10:00:00.000Z"); // Tue 15 Dec, 12:00 in Cairo

describe("formatReceived", () => {
  it("uses time, yesterday, weekday, then date", () => {
    expect(formatReceived("2026-12-15T07:05:00.000Z", now, tz)).toBe("9:05 AM");
    expect(formatReceived("2026-12-14T07:05:00.000Z", now, tz)).toBe("Yesterday");
    expect(formatReceived("2026-12-11T07:05:00.000Z", now, tz)).toBe("Fri");
    expect(formatReceived("2026-12-01T07:05:00.000Z", now, tz)).toBe("1 Dec");
    expect(formatReceived(new Date(0).toISOString(), now, tz)).toBe("Unknown date");
  });
});

describe("formatDue", () => {
  it("shows the time when known and end of day for bare-day deadlines", () => {
    expect(formatDue({ due: "2026-12-19T21:59:00.000Z", hasTime: true, kind: "deadline" }, tz)).toBe("Sat 19 Dec, 11:59 PM");
    expect(formatDue({ due: "2026-12-17T21:59:00.000Z", hasTime: false, kind: "deadline" }, tz)).toBe("Thu 17 Dec, end of day");
    expect(formatDue({ due: "2026-12-20T10:00:00.000Z", hasTime: false, kind: "event" }, tz)).toBe("Sun 20 Dec");
  });
});

describe("formatMoment", () => {
  it("names a past moment the way people do", () => {
    expect(formatMoment(Date.parse("2026-12-15T07:05:00.000Z"), now, tz)).toBe("9:05 AM");
    expect(formatMoment(Date.parse("2026-12-14T14:10:00.000Z"), now, tz)).toBe("yesterday, 4:10 PM");
    expect(formatMoment(Date.parse("2026-12-10T14:10:00.000Z"), now, tz)).toMatch(/^Thu,? 10 Dec$/);
  });
});

describe("shortDue", () => {
  it("fits a small label", () => {
    expect(shortDue({ due: "2026-12-15T21:59:00.000Z", hasTime: true }, now, tz)).toBe("today, 11:59 PM");
    expect(shortDue({ due: "2026-12-16T21:59:00.000Z", hasTime: false }, now, tz)).toBe("tomorrow");
    expect(shortDue({ due: "2026-12-18T10:00:00.000Z", hasTime: true }, now, tz)).toMatch(/^Fri,? 18 Dec, 12:00 PM$/);
  });
});

describe("relativeWhen", () => {
  it("says today for a day without a time, and now for a running event", () => {
    expect(relativeWhen({ due: "2026-12-15T21:59:00.000Z", hasTime: false, kind: "deadline" }, now, tz)).toBe("today");
    expect(relativeWhen({ due: "2026-12-15T09:30:00.000Z", hasTime: true, kind: "event" }, now, tz)).toBe("now");
    expect(relativeWhen({ due: "2026-12-15T15:00:00.000Z", hasTime: true, kind: "event" }, now, tz)).toBe("in 5 hours");
  });
});

describe("relativeDue and dueBucket", () => {
  it("counts calendar days in the user's time zone", () => {
    expect(relativeDue("2026-12-15T15:00:00.000Z", now, tz)).toBe("in 5 hours");
    expect(relativeDue("2026-12-16T21:59:00.000Z", now, tz)).toBe("tomorrow");
    expect(relativeDue("2026-12-19T21:59:00.000Z", now, tz)).toBe("in 4 days");
    expect(relativeDue("2027-01-15T10:00:00.000Z", now, tz)).toBe("in 4 weeks");
    expect(relativeDue("2026-12-13T10:00:00.000Z", now, tz)).toBe("2 days ago");
  });

  it("groups deadlines", () => {
    expect(dueBucket("2026-12-15T20:00:00.000Z", now, tz)).toBe("Today");
    expect(dueBucket("2026-12-16T21:59:00.000Z", now, tz)).toBe("Tomorrow");
    expect(dueBucket("2026-12-19T21:59:00.000Z", now, tz)).toBe("This week");
    expect(dueBucket("2027-01-02T10:00:00.000Z", now, tz)).toBe("Later");
    expect(dueBucket("2026-12-14T10:00:00.000Z", now, tz)).toBe("Overdue");
  });
});

describe("formatAgo", () => {
  it("summarizes elapsed time", () => {
    expect(formatAgo(undefined, now)).toBe("never");
    expect(formatAgo(now - 20_000, now)).toBe("just now");
    expect(formatAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatAgo(now - 3 * 36e5, now)).toBe("3 h ago");
  });
});
