import type { MailMessage } from "../types";
import { cleanMailText } from "./mailText";

const actionVerbs = /\b(submit|reply(?!\s+all)|respond|send|confirm|complete|register|attend|review|sign|upload)\b/i;
const deadlineTerms = /\b(deadline|due|before|by|until|11:59|midnight|tomorrow|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i;

const greeting = /^(?:dear|hello|hi|hey|good (?:morning|afternoon|evening)|greetings)\b[^.!?]{0,40}[,!:]\s*/i;
const signOff = /\b(?:best regards|kind regards|regards|sincerely|thanks|thank you|best wishes|cheers)\b[,.!]?\s*[^.!?]{0,60}$/i;

/** A short extractive summary of the body. The card already shows the subject, so it is only a fallback. */
export function summarizeMail(message: MailMessage): string {
  const body = cleanMailText(message.body || message.preview).replace(greeting, "").replace(signOff, "").trim();
  const text = body || cleanMailText(message.subject);
  if (!text) {
    return "No readable preview was available for this message.";
  }

  const subjectKey = cleanMailText(message.subject).toLowerCase().replace(/[.!?]+$/, "");
  const sentences = splitSentences(text).filter((sentence) => sentence === text || sentence.toLowerCase().replace(/[.!?]+$/, "") !== subjectKey);
  const usefulSentences = sentences.filter(isUsefulSentence);
  const actionSentence = usefulSentences.find((sentence) => actionVerbs.test(sentence));
  const deadlineSentence = usefulSentences.find((sentence) => deadlineTerms.test(sentence));
  const lead = usefulSentences.find((sentence) => sentence.length > 24) ?? sentences.find((sentence) => sentence.length > 24) ?? text;
  const summary = dedupeSentences([actionSentence, deadlineSentence, lead]).join(" ");

  return clampSummary(summary || text);
}

function splitSentences(value: string) {
  return value
    .split(/(?<=[.!?])\s+|\s+-\s+|\s+\|\s+/)
    .map(cleanMailText)
    .filter((sentence) => sentence.length > 0);
}

function dedupeSentences(values: Array<string | undefined>) {
  const seen = new Set<string>();
  return values.filter((value): value is string => {
    if (!value) {
      return false;
    }

    const key = value.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function clampSummary(value: string) {
  if (value.length <= 165) {
    return value;
  }
  return `${value.slice(0, 162).trim()}...`;
}

function isUsefulSentence(value: string) {
  return !/\b(disclaimer|before accepting any offer|before applying to any opportunity|posted based on|without any responsibility|without any liability|privacy policy|unsubscribe|click here|all shared opportunities)\b/i.test(value);
}
