import * as chrono from "chrono-node";
import type { DeadlineRisk, MailDeadline } from "../types";
import { toEnglishHints } from "./arabic";
import { splitSentences, type Sentence } from "./sentences";

export type DeadlineOptions = {
  /** When the email was received: relative dates ("tomorrow", "Sunday") resolve from here. */
  receivedAt: string;
  /** Current time: risk is how close the date is to now. */
  now: number;
  /** Fixed UTC offset in minutes (tests). Defaults to the browser's local time zone. */
  timezoneOffset?: number;
  /** Says what a line like "Date: 28/12/2026" is the date of. */
  subject?: string;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Words right before a date that make it a deadline ("by Sunday", "no later than 17/12"). */
const deadlinePreposition = /\b(?:by|before|until|till|due|deadline|no later than|not later than|closes?(?: on)?|ends?(?: on)?)\s*(?:is|on|at|:)?\s*(?:the\s+)?$/i;
/** Words anywhere in the sentence that make a date a deadline. */
const deadlineSentence =
  /\b(?:deadline|due|submit|submission|register|registration|apply|application|upload|hand in|fill(?: in| out)?|complete|confirm|reply|respond|last day|closes?|closing)\b/i;
/** Words that make a date an event worth showing (quiz moved to Sunday, lecture on Monday). */
const eventSentence =
  /\b(?:quiz(?:zes)?|(?:exam|midterm|final|lecture|lab|tutorial|session|meeting|seminar|workshop|presentation|interview|evaluation|defense|defence|orientation|event|fair|competition|hackathon|conference|webinar|trip|tournament)s?|ceremony|postponed|rescheduled|moved|held|takes place)\b/i;
/** Words right before the day something opens. "Registration opens on 3/1" is worth knowing, but nothing is due then. */
const openingPreposition = /\b(?:opens?|starts?|begins?)\s*(?:on|at|from)?\s*(?:the\s+)?$/i;
/** "Date: 28/12/2026" on a line of its own, and the "Time: 10:30" that often follows it. */
const labelledDate = /^(?:(?:the|new|exam|quiz)\s+)*(?:date|day|when)\s*[:–-]/i;
const labelledTime = /^(?:time|hour)\s*[:–-]\s*(?=\D{0,6}\d)/i;
/** Words that say an old date gives way to a new one. */
const moveSentence = /\b(?:moved|postponed|rescheduled|shifted|changed|extended|instead of|brought forward)\b/i;
/** Words right before the date that no longer counts ("moved from Sunday", "instead of 20/12"). */
const oldDatePreposition = /\b(?:from|instead of|rather than|originally(?: (?:on|for|scheduled for))?|previously(?: on)?|was(?: on)?)\s*(?:the\s+)?$/i;
const cancelledSentence = /\bcancell?ed\b|\bwill not (?:be held|take place)\b/i;
/** "Next week" names no day, so it would only look like a date. */
const vagueDate = /^(?:(?:in|on|the|by)\s+)*(?:next|this|coming|following|last)\s+(?:week|month|year|semester|weekend)$/i;

const MAX_DATES = 4;

export function extractDeadlines(text: string, { receivedAt, now, timezoneOffset, subject }: DeadlineOptions): MailDeadline[] {
  const receivedTime = Date.parse(receivedAt);
  const reference = Number.isNaN(receivedTime) || receivedTime <= 0 ? new Date(now) : new Date(receivedTime);
  return dedupe(joinTimes(splitSentences(text), subject).flatMap((sentence) => datesInSentence(sentence, reference, now, timezoneOffset))).slice(0, MAX_DATES);
}

/** Puts "Time: 10:30" back with the "Date: 28/12/2026" above it, under the subject they belong to. */
function joinTimes(sentences: Sentence[], subject: string | undefined): Sentence[] {
  return sentences.map((sentence, index) => {
    if (!labelledDate.test(sentence.text)) {
      return sentence;
    }
    const time = sentences.slice(index + 1, index + 3).find((next) => labelledTime.test(next.text));
    return { text: time ? `${sentence.text}, ${time.text.replace(labelledTime, "")}` : sentence.text, above: subject ?? sentence.above };
  });
}

function datesInSentence({ text: original, above: originalAbove }: Sentence, reference: Date, now: number, timezoneOffset?: number): MailDeadline[] {
  // The rules below read English; Arabic keeps its own words in the label.
  const text = toEnglishHints(original);
  const above = originalAbove && toEnglishHints(originalAbove);
  const moved = moveSentence.test(text);
  const dates = parseDates(text, reference, timezoneOffset);
  return dates.flatMap((parsed): MailDeadline[] => {
    const before = text.slice(Math.max(0, parsed.index - 40), parsed.index);
    if (vagueDate.test(parsed.text) || (moved && !parsed.end && dates.length > 1 && oldDatePreposition.test(before))) {
      return [];
    }

    // A line that is only a date takes its meaning from the short line above it: "Due date", then "20/12".
    const isBareDate = parsed.text.length >= text.length * 0.6 && (above?.length ?? 0) <= 40;
    const context = above && (isBareDate || labelledDate.test(text)) ? `${above} ${text}` : text;
    const isOpening = !parsed.end && openingPreposition.test(before);
    const isDeadline = !isOpening && (deadlinePreposition.test(before) || deadlineSentence.test(context));
    const isEvent = !isDeadline && (eventSentence.test(context) || (isOpening && deadlineSentence.test(context)));
    // "The exam starts at 10:30" doesn't say on which day, and guessing "today" would be worse than nothing.
    const namesDay = parsed.start.isCertain("day") || parsed.start.isCertain("weekday");
    if (!isDeadline && !(isEvent && namesDay)) {
      return [];
    }

    // "Open from 20/12 to 24/12" is due on the 24th, and "moved from Sunday to Tuesday" means Tuesday.
    const when = parsed.end && (isDeadline || (moved && !sameDay(parsed.start, parsed.end))) ? parsed.end : parsed.start;
    const hasTime = when.isCertain("hour") || parsed.start.isCertain("hour");
    const due = resolve(when, { hasTime, isDeadline, isMidnight: /\bmidnight\b/i.test(parsed.text) });

    const deadline: MailDeadline = {
      kind: isDeadline ? "deadline" : "event",
      label: toLabel(original),
      dateText: parsed.text,
      due: due.toISOString(),
      hasTime,
      risk: "none"
    };
    // "Tomorrow's lecture is cancelled" is worth knowing, but nothing is happening tomorrow.
    if (cancelledSentence.test(text) && !moved) {
      return [{ ...deadline, cancelled: true }];
    }
    return [{ ...deadline, risk: riskFor(deadline, now) }];
  });
}

function resolve(when: chrono.ParsedComponents, { hasTime, isDeadline, isMidnight }: { hasTime: boolean; isDeadline: boolean; isMidnight: boolean }) {
  if (!hasTime && when instanceof chrono.ParsingComponents) {
    // "Due Thursday" means the end of Thursday. An event with no time sits at noon and counts all day.
    when.imply("hour", isDeadline ? 23 : 12).imply("minute", isDeadline ? 59 : 0);
  }
  // "Tuesday at 2" is 2 PM: nothing at a university happens between 1 and 6 in the morning.
  const hour = when.get("hour") ?? 0;
  if (hasTime && !when.isCertain("meridiem") && hour >= 1 && hour <= 6) {
    return new Date(when.date().getTime() + 12 * HOUR);
  }
  const date = when.date();
  // "Sunday at midnight" is the end of Sunday, not its first minute.
  if (isDeadline && isMidnight && when.get("hour") === 0) {
    const namesDay = when.isCertain("day") || when.isCertain("weekday");
    return new Date(date.getTime() + (namesDay ? 24 * HOUR : 0) - MINUTE);
  }
  return date;
}

function sameDay(a: chrono.ParsedComponents, b: chrono.ParsedComponents) {
  return a.get("day") === b.get("day") && a.get("month") === b.get("month");
}

/** How urgent a date is relative to now. Past dates carry no risk. */
export function riskForDue(due: string, now: number): DeadlineRisk {
  const hours = (Date.parse(due) - now) / HOUR;
  if (Number.isNaN(hours) || hours < 0) {
    return "none";
  }
  if (hours <= 24) {
    return "critical";
  }
  if (hours <= 72) {
    return "high";
  }
  if (hours <= 168) {
    return "medium";
  }
  return "low";
}

/** The moment a date stops mattering: events with no time last all day, timed ones stay an hour. */
export function expiresAt(deadline: Pick<MailDeadline, "due" | "hasTime" | "kind">) {
  const due = Date.parse(deadline.due ?? "");
  if (deadline.kind !== "event") {
    return due;
  }
  return deadline.hasTime ? due + HOUR : due + 12 * HOUR - MINUTE;
}

/** Risk of a whole date: an event happening right now is still as urgent as it gets. */
export function riskFor(deadline: Pick<MailDeadline, "due" | "hasTime" | "kind">, now: number): DeadlineRisk {
  const due = Date.parse(deadline.due ?? "");
  return due < now && expiresAt(deadline) >= now ? "critical" : riskForDue(deadline.due ?? "", now);
}

/** True for a date that is still ahead (or happening now) and was not cancelled, replaced or removed by the student. */
export function isUpcoming(deadline: MailDeadline, now: number): deadline is MailDeadline & { due: string } {
  return deadline.due !== undefined && !deadline.cancelled && !deadline.replaced && !deadline.dismissed && expiresAt(deadline) >= now;
}

/** True when an email had deadlines and every one of them is over: what it asked for no longer counts as a task. */
export function deadlinesPassed(deadlines: MailDeadline[], now: number) {
  const dated = deadlines.filter((deadline) => deadline.kind === "deadline" && deadline.due && !deadline.dismissed && !deadline.movedTo?.dismissed);
  return dated.length > 0 && !dated.some((deadline) => isUpcoming(deadline, now));
}

/**
 * GUC writes numeric dates day-first (17/12), so numeric dates use chrono's British parser.
 * That parser misreads "Dec 20" as December 2020, so everything else uses the default parser.
 */
function parseDates(text: string, reference: Date, timezoneOffset?: number) {
  const ref = timezoneOffset === undefined ? reference : { instant: reference, timezone: timezoneOffset };
  const options = { forwardDate: true };
  const isNumeric = (result: chrono.ParsedResult) => /\d{1,2}[/.-]\d{1,2}/.test(result.text);

  const dayFirst = chrono.en.GB.parse(text, ref, options).filter(isNumeric);
  const textual = chrono.en.casual.parse(text, ref, options).filter((result) => !isNumeric(result));
  const found = [...dayFirst, ...textual].sort((a, b) => a.index - b.index);
  // "Wednesday the 30th of December" is one day, not two.
  return found.filter((result, index) => {
    const next = found[index + 1];
    const isWeekdayOnly = result.start.isCertain("weekday") && !result.start.isCertain("day") && !result.start.isCertain("hour");
    return !(isWeekdayOnly && next?.start.isCertain("day") && /^[\s,]*(?:the\s+)?$/i.test(text.slice(result.index + result.text.length, next.index)));
  });
}

const greeting = /^(?:dear|hello|hi|hey|greetings|good (?:morning|afternoon|evening))\b[^,!:.]{0,40}[,!:]\s*/i;

function toLabel(text: string) {
  const sentence = text
    .replace(/^(?:[-*•·▪◦]|\d{1,2}[.)])\s+/, "")
    .replace(greeting, "")
    .replace(/[.!?؟\s]+$/, "");
  const trimmed = sentence.length > 110 ? `${sentence.slice(0, 107).trim()}...` : sentence;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function dedupe(deadlines: MailDeadline[]) {
  const seen = new Set<string>();
  return deadlines.filter((deadline) => {
    const key = `${deadline.kind}|${deadline.due}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
