import { hasArabic } from "../services/arabic";
import type { Conversation } from "../services/threads";
import { formatEmail, isArabicEmail, oneLine, todayLine, untrustedNote } from "./brief";
import { AiError, type AiProvider, type GenerateRequest } from "./provider";

export const REPLY_SYSTEM = [
  "You draft a reply to one email, written as the university student who received it.",
  untrustedNote,
  "Write in the language of the email. Be polite, clear and short: at most 120 words.",
  // A made-up excuse or promise sent to a professor is worse than no draft.
  "Say only what the student asked for. Never invent facts, reasons, promises or attachments. Where something is missing, leave a gap in square brackets, like [your ID].",
  "Reply with the text of the email only: no subject line, no comments, no quotation marks."
].join("\n");

export async function draftReply({
  item,
  wish,
  provider,
  now = Date.now(),
  ...hooks
}: {
  item: Conversation;
  /** What the student wants to say, in their own words. May be empty. */
  wish: string;
  provider: AiProvider;
  now?: number;
} & Pick<GenerateRequest, "signal" | "onWait" | "onDownloadProgress">): Promise<string> {
  if (provider.noArabic && (isArabicEmail(item) || hasArabic(wish))) {
    throw new AiError("This AI doesn't write Arabic. A cloud AI from Settings can.", "Failed");
  }
  const prompt = [
    todayLine(now),
    formatEmail(item, 1, provider.perEmailChars),
    "",
    wish.trim()
      ? `What the student wants to say: ${oneLine(wish, 600)}`
      : "The student gave no instructions. Thank the sender and answer only what the email asks for, with gaps in square brackets."
  ].join("\n");
  const text = tidy(await provider.generate({ system: REPLY_SYSTEM, prompt, ...hooks }));
  if (!text) {
    throw new AiError("The AI returned an empty draft. Try again.", "BadOutput");
  }
  return text;
}

/** Drops the wrapping small models add around the text they were asked for. */
function tidy(reply: string) {
  return reply
    .replace(/^\s*```\w*\n?|\n?```\s*$/g, "")
    .replace(/^\s*(?:here(?:'s| is)[^\n]*:|sure[^\n]*:)\s*\n+/i, "")
    .replace(/^\s*subject:[^\n]*\n+/i, "")
    .trim()
    .replace(/^"([\s\S]*)"$/, "$1")
    .slice(0, 4000)
    .trim();
}
