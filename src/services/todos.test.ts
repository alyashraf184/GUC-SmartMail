import { describe, expect, it } from "vitest";
import type { EmailDigest } from "../ai/brief";
import type { MailMessage } from "../types";
import { analyzeMessages } from "./analyzer";
import { withMarks, type Marks } from "./marks";
import { groupThreads } from "./threads";
import { buildTodos, tickChanges } from "./todos";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const mail = (id: string, hoursAgo: number, subject: string, body: string, sender = "Dr. Mona Hamdy"): MailMessage => ({
  id,
  subject,
  sender,
  receivedAt: new Date(now - hoursAgo * 36e5).toISOString(),
  preview: body,
  body
});
const read = (...messages: MailMessage[]) => groupThreads(analyzeMessages(messages, { now }));
const digest = (id: string, actions: string[], extra: Partial<EmailDigest> = {}): [string, EmailDigest] => [id, { id, summary: "", actions, importance: "high", fromAi: true, ...extra }];
const list = (...args: Parameters<typeof buildTodos>) => buildTodos(...args).map((todo) => [todo.text, todo.due?.due.slice(0, 10)]);
const none = new Map<string, EmailDigest>();

it("keeps a task without a date when the student removes its new deadline", () => {
  const messages = [mail("a", 30, "CSEN 704 Assignment 3", "Submit assignment 3 by 17/12."), mail("ext", 2, "CSEN 704 Assignment 3", "The deadline of assignment 3 has been extended to 19/12.")];
  const items = analyzeMessages(messages, { now, isDismissed: (id) => id === "ext" });
  expect(list(groupThreads(items), none, {}, now)).toEqual([["Submit assignment 3 by 17/12", undefined]]);
});

describe("buildTodos", () => {
  it("lists tasks by due date, without any AI", () => {
    const items = read(
      mail("form", 3, "Advising form", "Please reply with the signed form.", "Student Affairs"),
      mail("lab", 5, "DMET 502 Lab 5", "Upload Lab 5 to the CMS before 18/12."),
      mail("a3", 9, "CSEN 704 Assignment 3", "Submit your solution by 16/12 at 11 PM.")
    );
    expect(list(items, none, {}, now)).toEqual([
      ["Submit your solution by 16/12 at 11 PM", "2026-12-16"],
      ["Upload Lab 5 to the CMS before 18/12", "2026-12-18"],
      ["Reply with the signed form", undefined]
    ]);
  });

  it("prefers the AI's wording, reads its dates, and skips what it calls unimportant", () => {
    const items = read(mail("a", 3, "CSEN 704", "Submit your solution by 18/12."), mail("b", 4, "Fair", "Register now via the link."));
    const digests = new Map([digest("a", ["Upload the PDF by Fri 18 Dec", "Pick a teammate"]), digest("b", ["Register for the fair"], { importance: "low" })]);
    expect(list(items, digests, {}, now)).toEqual([
      ["Upload the PDF by Fri 18 Dec", "2026-12-18"],
      ["Pick a teammate", "2026-12-18"]
    ]);
  });

  it("drops what is over, called off or too old", () => {
    const items = read(
      mail("late", 100, "CSEN 704 Lab 4", "Submit Lab 4 by 13/12."),
      mail("old", 24 * 20, "Form", "Please reply with the signed form.", "Student Affairs")
    );
    expect(list(items, none, {}, now)).toEqual([]);
  });

  it("moves the due date when a newer email extends it", () => {
    const items = read(
      mail("old", 60, "CSEN 704 Assignment 3", "Submit assignment 3 by 16/12."),
      mail("ext", 2, "CSEN 704 Assignment 3", "The deadline of assignment 3 has been extended to 19/12.")
    );
    expect(list(items, none, {}, now)).toEqual([["Submit assignment 3 by 16/12", "2026-12-19"]]);
  });

  it("lists a reminder once, and keeps it ticked", () => {
    const first = mail("first", 60, "CSEN 704 Assignment 3", "Submit assignment 3 by 16/12.");
    const reminder = mail("again", 2, "Reminder: CSEN 704 Assignment 3", "Please submit assignment 3 by 16/12.");
    const [ticked] = buildTodos(read(first), none, {}, now);
    const marks = withMarks({}, tickChanges(ticked!, [ticked!]), now - 50 * 36e5);
    const todos = buildTodos(read(first, reminder), none, marks, now);
    expect(todos).toHaveLength(1);
    expect(todos[0]!.done).toBe(true);
  });
});

describe("tickChanges", () => {
  const items = read(mail("a", 3, "CSEN 704", "Submit your solution by 18/12."));
  const tick = (marks: Marks, digests: Map<string, EmailDigest>, index: number, at = now) => {
    const todos = buildTodos(items, digests, marks, now);
    return withMarks(marks, tickChanges(todos[index]!, todos), at);
  };
  const states = (marks: Marks, digests: Map<string, EmailDigest>) => Object.fromEntries(buildTodos(items, digests, marks, now).map((todo) => [todo.text, todo.done]));
  const before = new Map([digest("a", ["Upload the PDF", "Pick a teammate"])]);
  const reworded = new Map([digest("a", ["Hand in the PDF"])]);

  it("keeps a finished email finished when the AI rewords its tasks", () => {
    const one = tick({}, before, 0);
    expect(states(one, reworded)).toEqual({ "Hand in the PDF": false });
    const both = tick(one, before, 0);
    expect(states(both, before)).toEqual({ "Upload the PDF": true, "Pick a teammate": true });
    expect(states(both, reworded)).toEqual({ "Hand in the PDF": true });
  });

  it("asks again when a newer email arrives, and can untick one of several", () => {
    const both = tick(tick({}, before, 0), before, 0);
    expect(states(tick(both, before, 0), before)).toEqual({ "Upload the PDF": false, "Pick a teammate": true });
    const old = withMarks({}, { "email|a": "done" }, now - 10 * 36e5);
    expect(states(old, reworded)).toEqual({ "Hand in the PDF": false });
  });
});
