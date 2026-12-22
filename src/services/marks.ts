/** What the student ticked off or threw out. Keys come from `taskKey`, `emailKey` and `dateKey`. */
export type Mark = "done" | "dismissed";
export type Marks = Record<string, { mark: Mark; at: number }>;

/** Marks older than this belong to mail nobody looks at any more. */
const KEEP_MS = 180 * 24 * 36e5;
const MAX_MARKS = 2000;

/** Ignores capitals, spaces and punctuation, so a reworded full stop doesn't bring a task back. */
function slug(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function taskKey(emailId: string, text: string) {
  return `task|${emailId}|${slug(text)}`;
}

/**
 * The key a task was marked under. The AI may word the same task differently next time ("Submit your
 * solution" / "You must submit your solution"), so a close match in the same email counts too.
 */
export function findTaskMark(marks: Marks, emailId: string, text: string): string | undefined {
  const exact = taskKey(emailId, text);
  if (marks[exact]) {
    return exact;
  }
  const prefix = `task|${emailId}|`;
  const words = new Set(slug(text).split(" "));
  return Object.keys(marks).find((key) => key.startsWith(prefix) && isSameTask(words, new Set(key.slice(prefix.length).split(" "))));
}

/** True when the student threw a task of this conversation out ("not a task for me"). */
export function hasRemovedTask(marks: Marks, emailId: string) {
  const prefix = `task|${emailId}|`;
  return Object.entries(marks).some(([key, { mark }]) => mark === "dismissed" && key.startsWith(prefix));
}

function isSameTask(a: Set<string>, b: Set<string>) {
  const [few, many] = a.size <= b.size ? [a, b] : [b, a];
  const shared = [...few].filter((word) => many.has(word));
  // "Submit lab 5" and "Submit lab 6" differ in the only word that matters.
  const sameNumbers = [...few].every((word) => !/\d/.test(word) || many.has(word));
  return few.size >= 3 && sameNumbers && shared.length / few.size >= 0.75;
}

/** Marks everything one email asks for: set once all its tasks are done. */
export function emailKey(emailId: string) {
  return `email|${emailId}`;
}

export function dateKey(emailId: string, deadline: { kind?: string; due?: string }) {
  return `date|${emailId}|${deadline.kind ?? ""}|${deadline.due ?? ""}`;
}

/** Sets or removes marks, and forgets the oldest when there are too many. */
export function withMarks(marks: Marks, changes: Record<string, Mark | null>, now: number): Marks {
  const next = { ...marks };
  Object.entries(changes).forEach(([key, mark]) => {
    if (mark) {
      next[key] = { mark, at: now };
    } else {
      delete next[key];
    }
  });
  const kept = Object.entries(next)
    .filter(([, { at }]) => now - at < KEEP_MS)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, MAX_MARKS);
  return Object.fromEntries(kept);
}
