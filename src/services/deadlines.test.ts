import { describe, expect, it } from "vitest";
import { deadlinesPassed, extractDeadlines, riskForDue } from "./deadlines";

const CAIRO = 120;
const received = "2026-12-14T06:10:00.000Z"; // Monday 08:10 in Cairo
const now = Date.parse("2026-12-15T10:00:00.000Z"); // Tuesday noon in Cairo

function extract(text: string, at = now, receivedAt = received) {
  return extractDeadlines(text, { receivedAt, now: at, timezoneOffset: CAIRO });
}

describe("extractDeadlines", () => {
  it("resolves weekday deadlines from the day the email arrived", () => {
    const [deadline] = extract("Please submit the revised lab report by Saturday 11:59 PM.");
    expect(deadline).toMatchObject({ kind: "deadline", dateText: "Saturday 11:59 PM", due: "2026-12-19T21:59:00.000Z", hasTime: true, risk: "medium" });
    expect(deadline?.label).toBe("Please submit the revised lab report by Saturday 11:59 PM");
  });

  it("reads numeric dates day-first and treats a bare day as end of day", () => {
    const [deadline] = extract("Registration closes on 17/12/2026.");
    expect(deadline).toMatchObject({ due: "2026-12-17T21:59:00.000Z", hasTime: false, risk: "high" });
  });

  it("reads textual month dates in the current year", () => {
    expect(extract("The deadline is Dec 20.")[0]?.due).toBe("2026-12-20T21:59:00.000Z");
  });

  it("rates a far-off 11:59 PM deadline as low, not critical", () => {
    expect(extract("Submit the final project by March 3 at 11:59 PM.")[0]?.risk).toBe("low");
  });

  it("rates tomorrow's date as urgent even when written as a date", () => {
    expect(extract("Upload your report by 16/12.")[0]?.risk).toBe("high");
    expect(extract("Upload your report by 16/12 at 9am.")[0]?.risk).toBe("critical");
  });

  it("expires 'tomorrow' deadlines from old emails", () => {
    const [deadline] = extract("Reply by tomorrow.", now, "2026-11-20T08:00:00.000Z");
    expect(deadline?.risk).toBe("none");
  });

  it("classifies rescheduled assessments as events", () => {
    expect(extract("Quiz 2 has been postponed to Sunday.")[0]).toMatchObject({ kind: "event", due: "2026-12-20T10:00:00.000Z", hasTime: false });
  });

  it("finds club and career events", () => {
    expect(extract("Our recruitment fair is on Thursday 17 December at 1 PM in the main lobby.")[0]).toMatchObject({ kind: "event", due: "2026-12-17T11:00:00.000Z" });
  });

  it("drops the greeting from labels", () => {
    expect(extract("Hello all, a reminder that Lab 5 should be uploaded before 18/12.")[0]?.label).toBe("A reminder that Lab 5 should be uploaded before 18/12");
  });

  it("does not mix a date with a request on another line", () => {
    expect(extract("Office hours\nMonday 28 December 10 AM\nSubmission is on the CMS\nThanks")).toEqual([]);
  });

  it("reads a date under its own heading", () => {
    expect(extract("Due date\n20/12/2026\nWorth 10%")[0]).toMatchObject({ kind: "deadline", due: "2026-12-20T21:59:00.000Z" });
    expect(extract("Quiz 2\nSunday 20 December 10 AM")[0]).toMatchObject({ kind: "event", due: "2026-12-20T08:00:00.000Z" });
  });

  it("uses the last day of a range as the deadline", () => {
    expect(extract("Registration is open from 20/12 to 24/12.")).toHaveLength(1);
    expect(extract("Registration is open from 20/12 to 24/12.")[0]).toMatchObject({ kind: "deadline", due: "2026-12-24T21:59:00.000Z", hasTime: false });
  });

  it("uses the new date when something moves", () => {
    expect(extract("Quiz 2 is moved from Sunday 20 December to Tuesday 22 December at 10 AM.").map((date) => date.due)).toEqual(["2026-12-22T08:00:00.000Z"]);
    expect(extract("Quiz 2 is on 22/12/2026 at 10:00 instead of 20/12/2026.").map((date) => date.due)).toEqual(["2026-12-22T08:00:00.000Z"]);
  });

  it("keeps the start of an event that runs for two hours", () => {
    expect(extract("The exam is on Sunday 20 December from 10 AM to 12 PM.")[0]).toMatchObject({ kind: "event", due: "2026-12-20T08:00:00.000Z", hasTime: true });
  });

  it("treats midnight as the end of the day", () => {
    expect(extract("Submit by Sunday at midnight.")[0]?.due).toBe("2026-12-20T21:59:00.000Z");
    expect(extract("Submit by midnight.")[0]?.due).toBe("2026-12-14T21:59:00.000Z");
  });

  it("marks cancelled events instead of listing them", () => {
    expect(extract("The lecture on Thursday 17 December is cancelled.")[0]).toMatchObject({ cancelled: true, risk: "none" });
  });

  it("does not turn 'next week' into a day", () => {
    expect(extract("The quiz is postponed to next week.")).toEqual([]);
  });

  it("takes an hour without AM or PM the way a timetable means it", () => {
    expect(extract("The revision session is on Thursday at 2.")[0]).toMatchObject({ due: "2026-12-17T12:00:00.000Z", hasTime: true });
    expect(extract("The quiz is on Thursday at 8:30.")[0]?.due).toBe("2026-12-17T06:30:00.000Z");
    expect(extract("The quiz is on Thursday at 14:00.")[0]?.due).toBe("2026-12-17T12:00:00.000Z");
    expect(extract("Submit by Thursday 2 AM.")[0]?.due).toBe("2026-12-17T00:00:00.000Z");
  });

  it("reads a weekday and its date as one day", () => {
    expect(extract("The lecture is on Wednesday the 30th of December in H16.").map((date) => date.due)).toEqual(["2026-12-30T10:00:00.000Z"]);
  });

  it("knows an opening day from a closing day", () => {
    const [opens, closes] = extract("Registration opens on 3 January and closes on 10 January.");
    expect(opens).toMatchObject({ kind: "event", due: "2027-01-03T10:00:00.000Z" });
    expect(closes).toMatchObject({ kind: "deadline", due: "2027-01-10T21:59:00.000Z" });
    expect(extract("Project evaluations will start on Sunday 27/12.")[0]).toMatchObject({ kind: "event", due: "2026-12-27T10:00:00.000Z" });
  });

  it("reads a date and a time listed under each other, for what the subject names", () => {
    const list = "Date: 28.12.2026\nTime: 10:30\nLocation: H19";
    const about = (subject: string) => extractDeadlines(list, { receivedAt: received, now, timezoneOffset: CAIRO, subject });
    expect(about("CSEN 704 Quiz 3")).toMatchObject([{ kind: "event", due: "2026-12-28T08:30:00.000Z", hasTime: true }]);
    expect(about("Lost umbrella")).toEqual([]);
  });

  it("doesn't guess the day of an event that only names a time", () => {
    expect(extract("The exam starts at 10:30 in H19.")).toEqual([]);
  });

  it("ignores dates with no deadline or event context", () => {
    expect(extract("Organized by the Data Science Club. Room 2/3 at 10am.")).toEqual([]);
    expect(extract("Sent on Monday from my phone.")).toEqual([]);
  });
});

describe("deadlinesPassed", () => {
  it("is true only when every deadline is over", () => {
    const old = extract("Submit lab 3 by tomorrow.", now, "2026-11-20T08:00:00.000Z");
    const next = extract("Submit lab 4 by Saturday.");
    expect(deadlinesPassed(old, now)).toBe(true);
    expect(deadlinesPassed([...old, ...next], now)).toBe(false);
    expect(deadlinesPassed([], now)).toBe(false);
  });
});

describe("riskForDue", () => {
  it("grades by hours left", () => {
    const at = Date.parse("2026-12-15T00:00:00.000Z");
    expect(riskForDue("2026-12-14T23:00:00.000Z", at)).toBe("none");
    expect(riskForDue("2026-12-15T20:00:00.000Z", at)).toBe("critical");
    expect(riskForDue("2026-12-17T00:00:00.000Z", at)).toBe("high");
    expect(riskForDue("2026-12-20T00:00:00.000Z", at)).toBe("medium");
    expect(riskForDue("2027-01-20T00:00:00.000Z", at)).toBe("low");
  });
});
