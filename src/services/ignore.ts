import type { MailMessage, UserProfile } from "../types";

/** Senders hidden everywhere unless the user edits the list in Settings. */
export const DEFAULT_IGNORED_SENDERS = ["English Center", "German Center", "OnSpot", "SCAD", "GUC Library", "Travel Office"];

/**
 * Words that mark an email as being about music. Matched as whole words in the sender and subject,
 * and in the first part of the body, so "bandwidth" or "Bandar" never count.
 */
const MUSIC_WORDS = [
  "music",
  "musical",
  "musician",
  "musicians",
  "concert",
  "concerts",
  "choir",
  "orchestra",
  "band",
  "bands",
  "singer",
  "singers",
  "singing",
  "karaoke",
  "open mic",
  "dj",
  "guitar",
  "piano",
  "violin",
  "drums",
  "drummer",
  "acapella",
  "a cappella",
  "jam session",
  "song",
  "songs",
  "playlist"
];

const musicPattern = new RegExp(`\\b(?:${MUSIC_WORDS.map((word) => word.replace(/ /g, "\\s+")).join("|")})\\b`, "i");

/** Lower case, letters and digits only: "On Spot", "onspot@" and "ONSPOT" all become "onspot". */
function squash(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export type IgnoreRules = Pick<UserProfile, "ignoredSenders" | "ignoreMusic">;

/** Why an email is hidden, or undefined when it is shown. */
export function ignoreReason(message: Pick<MailMessage, "sender" | "senderAddress" | "subject" | "preview" | "body">, rules: IgnoreRules): string | undefined {
  const from = squash(`${message.sender} ${message.senderAddress ?? ""}`);
  const sender = rules.ignoredSenders.find((entry) => {
    const key = squash(entry);
    return key.length > 0 && from.includes(key);
  });
  if (sender) {
    return `from ${sender}`;
  }
  if (rules.ignoreMusic) {
    const text = [message.sender, message.subject, (message.body || message.preview || "").slice(0, 600)].join("\n");
    if (musicPattern.test(text)) {
      return "about music";
    }
  }
  return undefined;
}

export function withoutIgnored<T extends Pick<MailMessage, "sender" | "senderAddress" | "subject" | "preview" | "body">>(messages: T[], rules: IgnoreRules): T[] {
  return messages.filter((message) => !ignoreReason(message, rules));
}
