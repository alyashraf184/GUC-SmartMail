import { isUpcoming } from "../services/deadlines";
import { topicKey } from "../services/todos";
import type { MailDeadline, SmartMailItem } from "../types";
import { dueBucket, type DueBucket } from "./format";

export type DatedEntry = {
  deadline: MailDeadline & { due: string };
  item: SmartMailItem;
  /** Other emails that mention the same date for the same thing (reminders, forwards). */
  alsoIn: SmartMailItem[];
};

export type DatedGroup = { bucket: DueBucket; entries: DatedEntry[] };

const bucketOrder: DueBucket[] = ["Today", "Tomorrow", "This week", "Later"];

/**
 * Every upcoming deadline and event across the scanned mail, soonest first. Reminder
 * emails about the same thing collapse into one entry.
 */
export function collectDatedEntries(items: SmartMailItem[], now: number, timeZone?: string): DatedGroup[] {
  const sorted = collect(items, (deadline) => isUpcoming(deadline, now));
  return bucketOrder
    .map((bucket) => ({ bucket, entries: sorted.filter((entry) => bucketOf(entry, now, timeZone) === bucket) }))
    .filter((group) => group.entries.length > 0);
}

/** Dates the student removed that would still be ahead, so a slip of the finger can be undone. */
export function collectRemovedDates(items: SmartMailItem[], now: number): DatedEntry[] {
  return collect(items, (deadline) => deadline.dismissed === true && isUpcoming({ ...deadline, dismissed: false }, now));
}

function collect(items: SmartMailItem[], wanted: (deadline: MailDeadline) => boolean): DatedEntry[] {
  const entries = new Map<string, DatedEntry>();

  // Highest priority first, so the entry's main email is the most relevant one.
  [...items]
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .forEach((item) => {
      item.deadlines.forEach((deadline) => {
        if (!deadline.due || !wanted(deadline)) {
          return;
        }
        const key = `${deadline.kind}|${deadline.due}|${topicKey(item.subject)}`;
        const existing = entries.get(key);
        if (!existing) {
          entries.set(key, { deadline: { ...deadline, due: deadline.due }, item, alsoIn: [] });
        } else if (existing.item.id !== item.id && !existing.alsoIn.some((other) => other.id === item.id)) {
          existing.alsoIn.push(item);
        }
      });
    });

  return [...entries.values()].sort((a, b) => Date.parse(a.deadline.due) - Date.parse(b.deadline.due) || b.item.priorityScore - a.item.priorityScore);
}

/** An event that already started, or lasts all day, still belongs under Today. */
function bucketOf(entry: DatedEntry, now: number, timeZone?: string) {
  const bucket = dueBucket(entry.deadline.due, now, timeZone);
  return bucket === "Overdue" ? "Today" : bucket;
}

