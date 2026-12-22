import type { EmailDigest } from "../ai/brief";
import type { MailDeadline } from "../types";
import { deadlinesPassed, expiresAt, extractDeadlines } from "./deadlines";
import { emailKey, findTaskMark, taskKey, type Mark, type Marks } from "./marks";
import type { Conversation } from "./threads";

export type Todo = {
  key: string;
  text: string;
  item: Conversation;
  /** When it has to be done, if the email says. */
  due?: MailDeadline & { due: string };
  done: boolean;
  /** Keys of the same task in reminder emails. */
  twins: string[];
};

const DAY = 24 * 36e5;
/** A task without a date can't expire by itself, so it leaves with the email's age. */
const UNDATED_DAYS = 14;
/** Below this, an email's "register now" is an invitation, not a task. */
const MIN_PRIORITY = 40;

/**
 * Everything the student still has to do, soonest first. The AI's wording is used where it read the
 * email; the rules in `analyzer` fill in for the rest, so the list works without any AI.
 */
export function buildTodos(conversations: Conversation[], digests: Map<string, EmailDigest>, marks: Marks, now: number): Todo[] {
  const todos: Todo[] = [];
  const byTopic = new Map<string, Todo>();

  conversations.forEach((item) => {
    const digest = digests.get(item.threadId);
    const fromAi = digest?.fromAi === true;
    if (item.reasons.includes("muted sender") || (fromAi ? digest.importance === "low" : item.priorityScore < MIN_PRIORITY)) {
      return;
    }

    (fromAi ? digest.actions : item.actionItems).forEach((text) => {
      const key = findTaskMark(marks, item.threadId, text) ?? taskKey(item.threadId, text);
      if (todos.some((todo) => todo.key === key)) {
        return;
      }
      const due = dueOf(text, item, now);
      if (marks[key]?.mark === "dismissed" || due === "over" || (!due && isStale(item, now))) {
        return;
      }
      const todo: Todo = { key, text, item, done: isDone(key, item, marks), twins: [], ...(due ? { due } : {}) };

      // "Reminder: submit assignment 3" asks for the same thing on the same day as the first email.
      const topic = due && `${due.due}|${topicKey(item.subject)}`;
      const twin = topic ? byTopic.get(topic) : undefined;
      if (twin && twin.item.threadId !== item.threadId) {
        twin.twins.push(key);
        twin.done ||= todo.done;
        return;
      }
      if (topic && !twin) {
        byTopic.set(topic, todo);
      }
      todos.push(todo);
    });
  });

  return todos.sort(
    (a, b) => Number(a.done) - Number(b.done) || dueTime(a) - dueTime(b) || b.item.priorityScore - a.item.priorityScore || Date.parse(b.item.receivedAt) - Date.parse(a.item.receivedAt)
  );
}

function dueTime(todo: Todo) {
  return todo.due ? Date.parse(todo.due.due) : Number.POSITIVE_INFINITY;
}

/** Ticked itself, or everything the email asked for was ticked and nothing new arrived since. */
function isDone(key: string, item: Conversation, marks: Marks) {
  const whole = marks[emailKey(item.threadId)];
  return marks[key]?.mark === "done" || (whole?.mark === "done" && whole.at >= Date.parse(item.receivedAt));
}

function isStale(item: Conversation, now: number) {
  return deadlinesPassed(item.deadlines, now) || now - Date.parse(item.receivedAt) > UNDATED_DAYS * DAY;
}

/** The date a task has to be done by; "over" when that moment passed or the thing was called off. */
function dueOf(text: string, item: Conversation, now: number): (MailDeadline & { due: string }) | "over" | undefined {
  const deadlines = item.deadlines.filter((deadline) => deadline.kind === "deadline" && deadline.due && !deadline.dismissed);
  const wrong = item.deadlines.filter((deadline) => deadline.dismissed);
  const words = text.toLowerCase();
  // The rules copy the sender's words, so a task contains its date. The AI writes its own ("by Thu 24 Dec").
  const written = extractDeadlines(`Due: ${text}`, { receivedAt: item.receivedAt, now }).find((deadline) => !wrong.some((other) => sameDay(other.due!, deadline.due!)));
  const found =
    deadlines.find((deadline) => words.includes(deadline.dateText.toLowerCase())) ??
    (written?.due && (deadlines.find((deadline) => sameDay(deadline.due!, written.due!)) ?? written)) ??
    (deadlines.length === 1 ? deadlines[0] : undefined);
  if (!found) {
    return undefined;
  }
  const current = found.movedTo ?? found;
  if (current.dismissed) {
    // The student removed the new date, and the old one no longer counts: still a task, but without a date.
    return undefined;
  }
  if (!current.due || current.cancelled || current.replaced || expiresAt(current) < now) {
    return "over";
  }
  return { ...current, due: current.due };
}

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** The marks to save when a task is ticked or unticked. `todos` is the whole list, for its neighbours from the same email. */
export function tickChanges(todo: Todo, todos: Todo[]): Record<string, Mark | null> {
  const siblings = todos.filter((other) => other.item.threadId === todo.item.threadId && other.key !== todo.key);
  const whole = emailKey(todo.item.threadId);
  if (!todo.done) {
    // Once all of an email's tasks are done they stay done, even if the AI words them differently next time.
    return { [todo.key]: "done", ...(siblings.every((other) => other.done) ? { [whole]: "done" as const } : {}) };
  }
  const changes: Record<string, Mark | null> = { [whole]: null, [todo.key]: null };
  todo.twins.forEach((key) => (changes[key] = null));
  siblings.filter((other) => other.done).forEach((other) => (changes[other.key] = "done"));
  return changes;
}

/** Subject without reply/forward prefixes and reminder words, for spotting the same topic. */
export function topicKey(subject: string) {
  return subject
    .toLowerCase()
    .replace(/^(?:\s*(?:re|fw|fwd|aw)\s*:\s*)+/g, "")
    .replace(/\b(?:final reminder|last reminder|reminder|urgent|updated?)\b[:\s-]*/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
