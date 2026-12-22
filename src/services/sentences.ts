import { cleanMailText } from "./mailText";

export type Sentence = {
  text: string;
  /** The line just above, when this sentence starts a line: "Due date" above "20/12". */
  above?: string;
};

/** Lines at least this long were probably wrapped by the sender's mail program, mid-sentence. */
const WRAPPED_LINE = 55;

/** Titles and shortenings whose full stop does not end a sentence. */
const abbreviation = /(?:^|[\s(])(?:dr|prof|eng|mr|mrs|ms|st|no|nr|vs|etc|e\.g|i\.e|approx|dept|bldg|rm|tel|ext)\.$/i;
const clockSuffix = /\b[ap]\.m\.$/i;

/**
 * Splits an email into sentences and keeps its line breaks: in "Office hours", "Monday 10 AM" and
 * "Submission is on the CMS" on three lines, Monday has nothing to do with the submission.
 */
export function splitSentences(text: string): Sentence[] {
  const sentences: Sentence[] = [];
  const lines = joinWrappedLines(text);
  lines.forEach((line, index) => {
    splitLine(line).forEach((sentence, position) => {
      const above = position === 0 ? lines[index - 1] : undefined;
      sentences.push(above ? { text: sentence, above } : { text: sentence });
    });
  });
  return sentences;
}

function joinWrappedLines(text: string) {
  const lines: string[] = [];
  // A blank line always separates; a single line break may just be a wrapped line.
  for (const block of text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    let previousRaw = "";
    block.split("\n").forEach((raw) => {
      const line = cleanMailText(raw);
      if (!line) {
        return;
      }
      const isBullet = /^(?:[-*•·▪◦]|\d{1,2}[.)])\s/.test(line);
      const previousEnds = /[.!?؟]$/.test(previousRaw);
      const continues = previousRaw !== "" && !isBullet && !previousEnds && (/^\p{Ll}/u.test(line) || previousRaw.length >= WRAPPED_LINE || /:$/.test(previousRaw));
      if (continues) {
        lines[lines.length - 1] = `${lines[lines.length - 1]} ${line}`;
      } else {
        lines.push(line);
      }
      previousRaw = line;
    });
  }
  return lines;
}

function splitLine(line: string) {
  const parts: string[] = [];
  let start = 0;
  for (const match of line.matchAll(/[.!?؟]+(?=\s|$)/g)) {
    const end = match.index + match[0].length;
    const before = line.slice(start, end);
    const after = line.slice(end).trimStart();
    const isAbbreviation = match[0] === "." && (abbreviation.test(before) || (clockSuffix.test(before) && !/^\p{Lu}/u.test(after)));
    // "at 11 a.m. on Sunday" goes on; a new sentence starts with a capital, a number or another script.
    if (after && (isAbbreviation || /^\p{Ll}/u.test(after))) {
      continue;
    }
    parts.push(before.trim());
    start = end;
  }
  parts.push(line.slice(start).trim());
  return parts.filter(Boolean);
}
