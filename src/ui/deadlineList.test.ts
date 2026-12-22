import { describe, expect, it } from "vitest";
import type { MailDeadline, SmartMailItem } from "../types";
import { collectDatedEntries, collectRemovedDates } from "./deadlineList";

const tz = "Africa/Cairo";
const now = Date.parse("2026-12-15T10:00:00.000Z");

const deadline = (due: string, kind: MailDeadline["kind"] = "deadline", risk: MailDeadline["risk"] = "high"): MailDeadline => ({
  label: "Submit it",
  dateText: "",
  risk,
  kind,
  due,
  hasTime: true
});

const item = (id: string, subject: string, priorityScore: number, deadlines: MailDeadline[]): SmartMailItem =>
  ({ id, subject, priorityScore, deadlines, sender: "S", receivedAt: "2026-12-14T10:00:00.000Z", preview: "" }) as SmartMailItem;

describe("collectDatedEntries", () => {
  it("groups upcoming dates by day and skips past ones", () => {
    const groups = collectDatedEntries(
      [
        item("a", "Lab 5", 50, [deadline("2026-12-16T21:59:00.000Z")]),
        item("b", "Quiz", 70, [deadline("2026-12-15T18:00:00.000Z", "event")]),
        item("c", "Internship", 30, [deadline("2027-01-10T21:59:00.000Z", "deadline", "low")]),
        item("d", "Old", 90, [deadline("2026-12-14T10:00:00.000Z", "deadline", "none")])
      ],
      now,
      tz
    );

    expect(groups.map((group) => [group.bucket, group.entries.map((entry) => entry.item.id)])).toEqual([
      ["Today", ["b"]],
      ["Tomorrow", ["a"]],
      ["Later", ["c"]]
    ]);
  });

  it("keeps an event with no time listed all day, and a running one for an hour", () => {
    const allDay = item("quiz", "Quiz 2", 70, [{ ...deadline("2026-12-15T10:00:00.000Z", "event"), hasTime: false }]);
    const running = item("lecture", "Lecture", 60, [deadline("2026-12-15T17:30:00.000Z", "event")]);
    const evening = Date.parse("2026-12-15T18:00:00.000Z");
    expect(collectDatedEntries([allDay, running], evening, tz).map((group) => [group.bucket, group.entries.map((entry) => entry.item.id)])).toEqual([
      ["Today", ["quiz", "lecture"]]
    ]);
    expect(collectDatedEntries([allDay, running], Date.parse("2026-12-15T22:30:00.000Z"), tz)).toEqual([]);
  });

  it("remembers removed dates apart from the list", () => {
    const due = "2026-12-18T21:59:00.000Z";
    const items = [item("a", "Lab", 50, [{ ...deadline(due), dismissed: true }]), item("b", "Old", 50, [{ ...deadline("2026-12-10T21:59:00.000Z"), dismissed: true }])];
    expect(collectDatedEntries(items, now, tz)).toEqual([]);
    expect(collectRemovedDates(items, now).map((entry) => entry.item.id)).toEqual(["a"]);
  });

  it("leaves out cancelled and replaced dates", () => {
    const due = "2026-12-18T21:59:00.000Z";
    expect(collectDatedEntries([item("a", "Lab", 50, [{ ...deadline(due), cancelled: true }]), item("b", "Quiz", 50, [{ ...deadline(due), replaced: true }])], now, tz)).toEqual([]);
  });

  it("collapses reminders about the same thing into one entry", () => {
    const due = "2026-12-18T21:59:00.000Z";
    const [group] = collectDatedEntries(
      [item("first", "Assignment 3 released", 60, [deadline(due)]), item("reminder", "Reminder: Assignment 3 released", 80, [deadline(due)])],
      now,
      tz
    );

    expect(group?.entries).toHaveLength(1);
    expect(group?.entries[0]?.item.id).toBe("reminder");
    expect(group?.entries[0]?.alsoIn.map((other) => other.id)).toEqual(["first"]);
  });
});
