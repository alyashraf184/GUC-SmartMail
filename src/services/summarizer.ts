import type { MailMessage } from "../types";

const actionVerbs = /\b(submit|reply|respond|send|confirm|complete|register|attend|review|sign|upload)\b/i;
const deadlineTerms = /\b(deadline|due|before|by|until|11:59|midnight|tomorrow|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i;

export function summarizeMail(message: MailMessage): string {
  const text = cleanText(`${message.subject}. ${message.body || message.preview}`);
  if (!text) {
    return "No readable preview was available for this message.";
  }

  const sentences = splitSentences(text);
  const actionSentence = sentences.find((sentence) => actionVerbs.test(sentence));
  const deadlineSentence = sentences.find((sentence) => deadlineTerms.test(sentence));
  const lead = sentences.find((sentence) => sentence.length > 24) ?? text;
  const summary = dedupeSentences([actionSentence, deadlineSentence, lead]).join(" ");

  return clampSummary(summary || text);
}

function splitSentences(value: string) {
  return value
    .split(/(?<=[.!?])\s+|\s+-\s+|\s+\|\s+/)
    .map(cleanText)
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

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}
