import type { MailMessage, UserProfile } from "../types";

/** Senders hidden everywhere unless the user edits the list in Settings. */
export const DEFAULT_IGNORED_SENDERS = ["English Center", "German Center", "OnSpot", "SCAD", "GUC Library", "Travel Office"];

/** Words that are always about music. Matched as whole words, so "bandwidth" or "Bandar" never count. */
const MUSIC_WORDS = [
  "music",
  "musical",
  "musician",
  "musicians",
  "concert",
  "concerts",
  "choir",
  "orchestra",
  "singer",
  "singers",
  "karaoke",
  "open mic",
  "guitar",
  "violin",
  "drummer",
  "acapella",
  "a cappella",
  "jam session"
];

/** Words with a second meaning in coursework: frequency bands, a playlist class, a song database. */
const MAYBE_MUSIC_WORDS = ["band", "bands", "singing", "dj", "piano", "drums", "song", "songs", "playlist"];

const wordPattern = (words: string[], flags = "i") => new RegExp(`\\b(?:${words.map((word) => word.replace(/ /g, "\\s+")).join("|")})\\b`, flags);
const musicPattern = wordPattern(MUSIC_WORDS);
const maybeMusicPattern = wordPattern(MAYBE_MUSIC_WORDS);
const allMusicPattern = wordPattern([...MUSIC_WORDS, ...MAYBE_MUSIC_WORDS], "gi");

/** Mail from teaching staff, or about a course or graded work, is never hidden for a word in its text. */
const courseworkPattern = /\b[A-Z]{2,5}\s?-?\s?\d{3,4}\b|\b(?:[Qq]uiz(?:zes)?|[Aa]ssignments?|[Ee]xams?|[Mm]idterms?|[Ll]ab|[Ll]ectures?|[Tt]utorials?|[Ss]yllabus|[Gg]rades?)\b/;
const staffPattern = /\b(?:prof|professor|dr|doctor|eng|teaching assistant|ta)\b/i;

function isAboutMusic({ sender, subject, preview, body }: Pick<MailMessage, "sender" | "subject" | "preview" | "body">) {
  const title = `${sender}\n${subject}`;
  if (musicPattern.test(title)) {
    return true;
  }
  const text = (body || preview || "").slice(0, 600);
  if (staffPattern.test(sender) || courseworkPattern.test(`${subject}\n${text}`)) {
    return false;
  }
  // A doubtful word needs company, unless it is in the title: "Band auditions".
  const distinct = new Set([...`${title}\n${text}`.matchAll(allMusicPattern)].map((match) => match[0].toLowerCase()));
  return maybeMusicPattern.test(title) || musicPattern.test(text) || distinct.size >= 2;
}

/** Lower case, letters and digits only: "On Spot", "onspot@" and "ONSPOT" all become "onspot". */
function squash(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export type IgnoreRules = Pick<UserProfile, "ignoredSenders" | "ignoreMusic">;

type MailText = Pick<MailMessage, "sender" | "senderAddress" | "subject" | "preview" | "body">;

/** The rule that hides an email: an entry of the sender list, or the music filter. */
export type IgnoreRule = { kind: "sender"; entry: string } | { kind: "music" };

function matchRule(message: MailText, rules: IgnoreRules): IgnoreRule | undefined {
  const from = squash(`${message.sender} ${message.senderAddress ?? ""}`);
  const entry = rules.ignoredSenders.find((name) => {
    const key = squash(name);
    return key.length > 0 && from.includes(key);
  });
  if (entry) {
    return { kind: "sender", entry };
  }
  return rules.ignoreMusic && isAboutMusic(message) ? { kind: "music" } : undefined;
}

/** Why an email is hidden, or undefined when it is shown. */
export function ignoreReason(message: MailText, rules: IgnoreRules): string | undefined {
  const rule = matchRule(message, rules);
  return rule && describeRule(rule);
}

export function describeRule(rule: IgnoreRule) {
  return rule.kind === "sender" ? `from ${rule.entry}` : "about music";
}

/** The rules without one of them: how "Show this sender" brings mail back. */
export function withoutRule<T extends IgnoreRules>(rules: T, rule: IgnoreRule): T {
  return rule.kind === "music" ? { ...rules, ignoreMusic: false } : { ...rules, ignoredSenders: rules.ignoredSenders.filter((entry) => entry !== rule.entry) };
}

export type HiddenMail<T> = { message: T; rule: IgnoreRule };

/** Splits mail into what is shown and what the rules hide, with the rule behind each hidden email. */
export function splitIgnored<T extends MailText>(messages: T[], rules: IgnoreRules) {
  const shown: T[] = [];
  const hidden: Array<HiddenMail<T>> = [];
  messages.forEach((message) => {
    const rule = matchRule(message, rules);
    if (rule) {
      hidden.push({ message, rule });
    } else {
      shown.push(message);
    }
  });
  return { shown, hidden };
}
