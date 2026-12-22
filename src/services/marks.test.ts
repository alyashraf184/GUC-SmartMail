import { describe, expect, it } from "vitest";
import { dateKey, taskKey, withMarks } from "./marks";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const DAY = 24 * 36e5;

describe("marks", () => {
  it("finds the same task again after small rewording", () => {
    expect(taskKey("a", "Upload Lab 5.")).toBe(taskKey("a", "upload  lab 5"));
    expect(taskKey("a", "Upload Lab 5")).not.toBe(taskKey("b", "Upload Lab 5"));
    expect(taskKey("a", "سلم التقرير")).not.toBe(taskKey("a", "سجل الآن"));
  });

  it("keeps dates of one email apart", () => {
    expect(dateKey("a", { kind: "deadline", due: "x" })).not.toBe(dateKey("a", { kind: "event", due: "x" }));
  });

  it("sets, removes and forgets old marks", () => {
    let marks = withMarks({}, { a: "done", b: "dismissed" }, now);
    expect(marks).toEqual({ a: { mark: "done", at: now }, b: { mark: "dismissed", at: now } });
    marks = withMarks(marks, { a: null }, now);
    expect(Object.keys(marks)).toEqual(["b"]);
    expect(withMarks(marks, {}, now + 200 * DAY)).toEqual({});
  });
});
