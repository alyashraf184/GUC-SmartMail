import * as chrono from "chrono-node";
import type { DeadlineRisk, MailDeadline } from "../types";

export type DeadlineOptions = {
  /** When the email was received: relative dates ("tomorrow", "Sunday") resolve from here. */
  receivedAt: string;
  /** Current time: risk is how close the date is to now. */
  now: number;
  /** Fixed UTC offset in minutes (tests). Defaults to the browser's local time zone. */
  timezoneOffset?: number;
};

/** Words right before a date that make it a deadline ("by Sunday", "no later than 17/12"). */
const deadlinePreposition = /\b(?:by|before|until|till|due|deadline|no later than|not later than|closes?(?: on)?|ends?(?: on)?)\s*(?:is|on|at|:)?\s*(?:the\s+)?$/i;
/** Words anywhere in the sentence that make a date a deadline. */
const deadlineSentence =
  /\b(?:deadline|due|submit|submission|register|registration|apply|application|upload|hand in|fill(?: in| out)?|complete|confirm|reply|respond|last day|closes?|closing)\b/i;
/** Words that make a date an event worth showing (quiz moved to Sunday, lecture on Monday). */
const eventSentence =
  /\b(?:quiz|exam|midterm|final|lecture|lab|tutorial|session|meeting|seminar|workshop|presentation|interviews?|evaluation|defense|defence|orientation|event|fair|competition|hackathon|ceremony|conference|webinar|trip|tournament|postponed|rescheduled|moved|held|takes place)\b/i;

const MAX_DATES = 4;

export function extractDeadlines(text: string, { receivedAt, now, timezoneOffset }: DeadlineOptions): MailDeadline[] {
  const receivedTime = Date.parse(receivedAt);
  const reference = Number.isNaN(receivedTime) || receivedTime <= 0 ? new Date(now) : new Date(receivedTime);
  const results: MailDeadline[] = [];

  for (const parsed of parseDates(text, reference, timezoneOffset)) {
    const sentence = sentenceAround(text, parsed.index, parsed.text.length);
    const before = text.slice(Math.max(0, parsed.index - 40), parsed.index);
    const isDeadline = deadlinePreposition.test(before) || deadlineSentence.test(sentence);
    const isEvent = !isDeadline && eventSentence.test(sentence);
    if (!isDeadline && !isEvent) {
      continue;
    }

    const hasTime = parsed.start.isCertain("hour");
    if (isDeadline && !hasTime && parsed.start instanceof chrono.ParsingComponents) {
      // "Due Thursday" means the end of Thursday.
      parsed.start.imply("hour", 23).imply("minute", 59);
    }
    const due = parsed.start.date().toISOString();

    results.push({
      kind: isDeadline ? "deadline" : "event",
      label: toLabel(sentence),
      dateText: parsed.text,
      due,
      hasTime,
      risk: riskForDue(due, now)
    });
  }

  return dedupe(results).slice(0, MAX_DATES);
}

/** How urgent a date is relative to now. Past dates carry no risk. */
export function riskForDue(due: string, now: number): DeadlineRisk {
  const hours = (Date.parse(due) - now) / 36e5;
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

/** True when an email had deadlines and every one of them is over: what it asked for no longer counts as a task. */
export function deadlinesPassed(deadlines: MailDeadline[], now: number) {
  const dues = deadlines.filter((deadline) => deadline.kind === "deadline" && deadline.due).map((deadline) => Date.parse(deadline.due!));
  return dues.length > 0 && dues.every((due) => due < now);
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
  return [...dayFirst, ...textual].sort((a, b) => a.index - b.index);
}

function sentenceAround(text: string, index: number, length: number) {
  const start = Math.max(text.lastIndexOf(".", index - 1), text.lastIndexOf("\n", index - 1), text.lastIndexOf("!", index - 1), text.lastIndexOf("?", index - 1)) + 1;
  const endCandidates = [".", "\n", "!", "?"].map((mark) => text.indexOf(mark, index + length)).filter((position) => position >= 0);
  const end = endCandidates.length > 0 ? Math.min(...endCandidates) : text.length;
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

const greeting = /^(?:dear|hello|hi|hey|greetings|good (?:morning|afternoon|evening))\b[^,!:.]{0,40}[,!:]\s*/i;

function toLabel(text: string) {
  const sentence = text.replace(greeting, "");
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
