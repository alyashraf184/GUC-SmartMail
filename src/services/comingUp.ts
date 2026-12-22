import type { MailDeadline, SmartMailItem } from "../types";
import { isUpcoming } from "./deadlines";
import { hasRemovedTask, type Marks } from "./marks";
import { topicKey, type Todo } from "./todos";

export type DatedEntry = {
  deadline: MailDeadline & { due: string };
  item: SmartMailItem;
  /** Other emails that mention the same date for the same thing (reminders, forwards). */
  alsoIn: SmartMailItem[];
};

/** Below this, a club's booth would stand next to a midterm, and ring as loudly. */
const MIN_PRIORITY = 40;

/**
 * The dates that matter to the student, soonest first. `open` is all of them: they get reminders and go
 * into the calendar file. `comingUp` is what the to-do list doesn't already show: quizzes, exams,
 * lectures, and deadlines nobody turned into a task.
 */
export function planDates(items: SmartMailItem[], todos: Todo[], marks: Marks, now: number): { open: DatedEntry[]; comingUp: DatedEntry[] } {
  const comingUp: DatedEntry[] = [];
  const open = collectDates(items, now).filter((entry) => {
    if (entry.item.priorityScore < MIN_PRIORITY || entry.item.reasons.includes("muted sender")) {
      return false;
    }
    const emails = [entry.item, ...entry.alsoIn];
    const ids = new Set(emails.map((email) => email.id));
    const tasks = todos.filter((todo) => todo.due?.due === entry.deadline.due && [todo.item, ...todo.item.earlier].some((email) => ids.has(email.id)));
    if (tasks.length > 0) {
      return tasks.some((todo) => !todo.done);
    }
    // "Not a task for me" is about the deadline as well.
    if (entry.deadline.kind === "deadline" && emails.some((email) => hasRemovedTask(marks, email.conversationId ?? email.id))) {
      return false;
    }
    comingUp.push(entry);
    return true;
  });
  return { open, comingUp };
}

/** Every date ahead across the scanned mail. Reminder emails about the same thing collapse into one entry. */
export function collectDates(items: SmartMailItem[], now: number): DatedEntry[] {
  const entries = new Map<string, DatedEntry>();

  // Highest priority first, so the entry's main email is the most relevant one.
  [...items]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .forEach((item) => {
      item.deadlines.forEach((deadline) => {
        if (!isUpcoming(deadline, now)) {
          return;
        }
        const key = `${deadline.kind}|${deadline.due}|${topicKey(item.subject)}`;
        const existing = entries.get(key);
        if (!existing) {
          entries.set(key, { deadline, item, alsoIn: [] });
        } else if (existing.item.id !== item.id && !existing.alsoIn.some((other) => other.id === item.id)) {
          existing.alsoIn.push(item);
        }
      });
    });

  return [...entries.values()].sort((a, b) => Date.parse(a.deadline.due) - Date.parse(b.deadline.due) || b.item.priorityScore - a.item.priorityScore);
}
