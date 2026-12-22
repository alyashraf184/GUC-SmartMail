import type { MailChange, MailDeadline, MailMessage } from "../types";
import { toEnglishHints } from "./arabic";
import { splitSentences } from "./sentences";

/** What the change finder needs to know about an email. */
export type DatedMail = {
  message: MailMessage;
  deadlines: MailDeadline[];
  courses: string[];
};

export type SettledMail = { deadlines: MailDeadline[]; change?: MailChange };

/** How far back an announcement can still be the thing a newer email changes. */
const MAX_AGE_MS = 90 * 24 * 36e5;

const kinds: Array<[RegExp, MailChange["kind"]]> = [
  [/\bcancell?ed\b|\bwill not (?:be held|take place)\b/i, "cancelled"],
  [/\bextended\b|\bextension (?:of|to)\b/i, "extended"],
  [/\bpostponed\b|\bdelayed\b/i, "postponed"],
  [/\b(?:rescheduled|moved|shifted|relocated|brought forward)\b|\b(?:date|time|room|venue|location|hall|schedule)\b.{0,40}\bchanged\b|\bchange (?:of|in) (?:the )?(?:date|time|room|venue|location|schedule)\b|\binstead of\b/i, "moved"]
];

/** "Will not be postponed" and "if the lecture is cancelled" announce nothing. */
const notReally = /\b(?:not|never|no|cannot|can't|won't)\b[^.]{0,25}\b(?:postponed|extended|cancell?ed|rescheduled|moved|changed|extension)\b|\b(?:if|unless|in case|whether)\b[^.]{0,60}\b(?:postponed|extended|cancell?ed|rescheduled|moved|changed)\b/i;

const topicPattern =
  /\b(quiz|assignment|lab|project|milestone|tutorial|lecture|homework|report|exam|midterm|final|presentation|evaluation|session|interview|workshop|seminar|meeting|class|section|registration|application|submission|deadline|event|fair|trip|competition|orientation|webinar|defense)(?:zes|es|s)?\b\s*(?:#|no\.?\s*|number\s*)?(\d{1,2})?(?![\d/.:])/gi;

/** Words that describe a date rather than name a thing: useless for telling two things apart. */
const weakTopics = new Set(["deadline", "submission", "event", "session", "class", "section", "meeting", "report"]);

type Topic = { name: string; number?: string };

function topicsOf(text: string): Topic[] {
  return [...toEnglishHints(text).matchAll(topicPattern)].map((match) => ({ name: match[1]!.toLowerCase(), number: match[2] }));
}

function sameTopic(a: Topic[], b: Topic[]) {
  const named = (topics: Topic[]) => {
    const strong = topics.filter((topic) => !weakTopics.has(topic.name));
    return strong.length > 0 ? strong : topics;
  };
  return named(a).some((x) => named(b).some((y) => x.name === y.name && (!x.number || !y.number || x.number === y.number)));
}

function sameSource(a: DatedMail, b: DatedMail) {
  if (a.courses.length > 0 && b.courses.length > 0) {
    return a.courses.some((course) => b.courses.includes(course));
  }
  const key = (mail: DatedMail) => (mail.message.senderAddress || mail.message.sender).trim().toLowerCase();
  return key(a) === key(b);
}

/** The first sentence that announces a change to something with a name. The subject counts as a sentence. */
function findChange({ message, deadlines }: DatedMail): (MailChange & { topics: Topic[] }) | undefined {
  const subjectTopics = topicsOf(message.subject);
  for (const { text: original } of splitSentences(`${message.subject}\n\n${message.body || message.preview}`)) {
    const text = toEnglishHints(original);
    const kind = kinds.find(([pattern]) => pattern.test(text))?.[1];
    if (!kind || notReally.test(text)) {
      continue;
    }
    const own = topicsOf(text);
    const topics = own.some((topic) => !weakTopics.has(topic.name)) ? own : [...own, ...subjectTopics];
    if (topics.length === 0) {
      continue;
    }
    const label = original.replace(/[.!?؟\s]+$/, "");
    // The new date is usually in the same sentence; "Quiz 2 postponed" as a subject leaves it to the body.
    // A date the student removed still counts here: the quiz isn't on its old day either way.
    const live = deadlines.filter((deadline) => deadline.due && !deadline.cancelled);
    const next = kind === "cancelled" ? undefined : (live.find((deadline) => text.includes(deadline.dateText)) ?? live[0]);
    return { kind, sentence: label.length > 180 ? `${label.slice(0, 177).trim()}...` : label, topics, ...(next ? { next } : {}) };
  }
  return undefined;
}

/**
 * Finds emails that postpone, move, extend or cancel something, and marks the dates they replace in
 * older emails. Without this, "Quiz 2 on Thursday" stays listed next to "Quiz 2 postponed to Monday".
 */
export function settleChanges(mails: DatedMail[]): SettledMail[] {
  const settled: SettledMail[] = mails.map((mail) => ({ deadlines: mail.deadlines }));
  const newestFirst = mails
    .map((mail, index) => ({ mail, index, at: Date.parse(mail.message.receivedAt) }))
    .sort((a, b) => b.at - a.at);

  newestFirst.forEach(({ mail, index, at }, position) => {
    const found = findChange(mail);
    if (!found) {
      return;
    }
    const { topics, ...change } = found;
    const cancelledDays = mail.deadlines.filter((deadline) => deadline.cancelled && deadline.due).map((deadline) => dayOf(deadline));
    let previous: MailDeadline | undefined;

    newestFirst.slice(position + 1).forEach((older) => {
      if (at - older.at > MAX_AGE_MS || !sameSource(mail, older.mail)) {
        return;
      }
      const subject = topicsOf(older.mail.message.subject);
      settled[older.index]!.deadlines = settled[older.index]!.deadlines.map((deadline) => {
        const own = topicsOf(deadline.label);
        const about = own.some((topic) => !weakTopics.has(topic.name)) ? own : [...own, ...subject];
        if (!deadline.due || deadline.replaced || deadline.cancelled || !sameTopic(topics, about)) {
          return deadline;
        }
        const isReplaced =
          change.kind === "cancelled"
            ? cancelledDays.length === 0 || cancelledDays.includes(dayOf(deadline))
            : // A new room on the same day changes nothing about the date.
              change.next !== undefined && dayOf(change.next) !== dayOf(deadline) && change.next.kind === deadline.kind;
        if (!isReplaced) {
          return deadline;
        }
        previous ??= deadline;
        return { ...deadline, replaced: true, risk: "none" as const, ...(change.next ? { movedTo: change.next } : {}) };
      });
    });

    const { next, ...rest } = change;
    settled[index]!.change = { ...rest, ...(next && !next.dismissed ? { next } : {}), ...(previous ? { previous } : {}) };
  });

  return settled;
}

function dayOf(deadline: MailDeadline) {
  return new Date(deadline.due!).toDateString();
}
