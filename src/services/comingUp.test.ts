import { describe, expect, it } from "vitest";
import type { MailDeadline, MailMessage, SmartMailItem } from "../types";
import { analyzeMessages } from "./analyzer";
import { collectDates, planDates } from "./comingUp";
import { withMarks } from "./marks";
import { groupThreads } from "./threads";
import { buildTodos, tickChanges } from "./todos";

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

const ids = (entries: Array<{ item: SmartMailItem }>) => entries.map((entry) => entry.item.id);

describe("collectDates", () => {
  it("lists upcoming dates soonest first and skips past ones", () => {
    const found = collectDates(
      [
        item("a", "Lab 5", 50, [deadline("2026-12-16T21:59:00.000Z")]),
        item("b", "Quiz", 70, [deadline("2026-12-15T18:00:00.000Z", "event")]),
        item("d", "Old", 90, [deadline("2026-12-14T10:00:00.000Z", "deadline", "none")])
      ],
      now
    );
    expect(ids(found)).toEqual(["b", "a"]);
  });

  it("keeps an event with no time listed all day, and a running one for an hour", () => {
    const allDay = item("quiz", "Quiz 2", 70, [{ ...deadline("2026-12-15T10:00:00.000Z", "event"), hasTime: false }]);
    const running = item("lecture", "Lecture", 60, [deadline("2026-12-15T17:30:00.000Z", "event")]);
    expect(ids(collectDates([allDay, running], Date.parse("2026-12-15T18:00:00.000Z")))).toEqual(["quiz", "lecture"]);
    expect(collectDates([allDay, running], Date.parse("2026-12-15T22:30:00.000Z"))).toEqual([]);
  });

  it("leaves out cancelled, replaced and removed dates", () => {
    const due = "2026-12-18T21:59:00.000Z";
    const without = (change: Partial<MailDeadline>) => item("x", "Lab", 50, [{ ...deadline(due), ...change }]);
    expect(collectDates([without({ cancelled: true }), without({ replaced: true }), without({ dismissed: true })], now)).toEqual([]);
  });

  it("collapses reminders about the same thing into one entry", () => {
    const due = "2026-12-18T21:59:00.000Z";
    const found = collectDates([item("first", "Assignment 3 released", 60, [deadline(due)]), item("reminder", "Reminder: Assignment 3 released", 80, [deadline(due)])], now);
    expect(ids(found)).toEqual(["reminder"]);
    expect(found[0]!.alsoIn.map((other) => other.id)).toEqual(["first"]);
  });
});

describe("planDates", () => {
  const mail = (id: string, subject: string, body: string, sender = "Dr. Mona Hamdy"): MailMessage => ({ id, subject, sender, body, preview: body, receivedAt: new Date(now - 3 * 36e5).toISOString() });
  const items = analyzeMessages(
    [
      mail("lab", "CSEN 704 Lab 5", "Submit Lab 5 by 18/12 at 10 PM."),
      mail("quiz", "CSEN 704 Quiz 2", "Quiz 2 is on 20/12 at 10 AM."),
      mail("fees", "Tuition fees", "Tuition fees are due on 21/12.", "Student Affairs"),
      mail("fair", "Club booths", "Our club event is on 17/12 at 1 PM.", "GUC Events")
    ],
    { now }
  );
  const conversations = groupThreads(items);
  const plan = (marks = {}) => planDates(items, buildTodos(conversations, new Map(), marks, now), marks, now);
  const todos = buildTodos(conversations, new Map(), {}, now);

  it("shows what the to-do list doesn't, and leaves club events out", () => {
    expect(todos.map((todo) => todo.item.id)).toEqual(["lab"]);
    const { open, comingUp } = plan();
    expect(ids(comingUp)).toEqual(["quiz", "fees"]);
    expect(ids(open)).toEqual(["lab", "quiz", "fees"]);
  });

  it("is done with a deadline once its task is ticked off or removed", () => {
    for (const marks of [withMarks({}, tickChanges(todos[0]!, todos), now), withMarks({}, { [todos[0]!.key]: "dismissed" }, now)]) {
      const { open, comingUp } = plan(marks);
      expect(ids(open)).toEqual(["quiz", "fees"]);
      expect(ids(comingUp)).toEqual(["quiz", "fees"]);
    }
  });
});
