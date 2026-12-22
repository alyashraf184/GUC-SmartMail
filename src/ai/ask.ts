import { z } from "zod";
import { hasArabic } from "../services/arabic";
import { isTimeQuestion, searchMail, upcomingOf } from "../services/search";
import type { Conversation } from "../services/threads";
import { formatDue } from "../ui/format";
import { formatEmail, isArabicEmail, oneLine, parseJson, selectLatest, todayLine, untrustedNote } from "./brief";
import { AiError, type AiProvider, type GenerateRequest } from "./provider";

export const ASK_SYSTEM = [
  "You answer a student's question about their own university emails at the German University in Cairo (GUC).",
  untrustedNote,
  "Answer only from the emails given. If they don't contain the answer, say you didn't find it in the recent emails; never guess.",
  "Answer in the language of the question, in at most 4 short sentences of plain text. Write dates as calendar dates, like Thu 24 Dec. When emails disagree, the newest one wins; say so.",
  "List the numbers of the emails the answer comes from.",
  "Reply with JSON only."
].join("\n");

const askSchema = {
  type: "object",
  properties: { answer: { type: "string" }, emails: { type: "array", items: { type: "integer" } } },
  required: ["answer", "emails"]
};
const askReply = z.object({ answer: z.string(), emails: z.array(z.coerce.number().int()).catch([]).default([]) });

/** Emails sent in full. More would only blur the answer, and cost a free plan its daily limit. */
const MAX_EMAILS = 8;
const MAX_DATE_LINES = 12;

export type Exchange = { question: string; answer: string };
export type Answer = { answer: string; refs: string[] };

/** The emails a question is about. Runs on this computer; also the whole answer when there is no AI. */
export function findEmails(conversations: Conversation[], question: string, now: number, previous?: Exchange) {
  const found = searchMail(conversations, question, now);
  // "And where is it?" only makes sense together with the question before it.
  return found.length > 0 || !previous ? found : searchMail(conversations, `${previous.question} ${question}`, now);
}

/** The conversations with dates ahead, soonest first. */
function datedConversations(conversations: Conversation[], now: number) {
  const first = (item: Conversation) => Date.parse(upcomingOf(item, now)[0]!.due);
  return conversations
    .filter((item) => upcomingOf(item, now).length > 0)
    .sort((a, b) => first(a) - first(b))
    .slice(0, MAX_DATE_LINES);
}

function dateLine(item: Conversation, n: number, now: number) {
  const dates = upcomingOf(item, now)
    .slice(0, 2)
    .map((deadline) => `${deadline.kind === "event" ? "event" : "due"} ${formatDue(deadline)}`);
  return `[${n}] ${oneLine(item.subject, 90)}, from ${oneLine(item.sender, 40)}: ${dates.join(", ")}`;
}

export async function askMail({
  question,
  conversations,
  provider,
  previous,
  now = Date.now(),
  ...hooks
}: {
  question: string;
  conversations: Conversation[];
  provider: AiProvider;
  previous?: Exchange;
  now?: number;
} & Pick<GenerateRequest, "signal" | "onWait" | "onDownloadProgress">): Promise<Answer> {
  const matches = findEmails(conversations, question, now, previous);
  if (provider.noArabic && (hasArabic(question) || (matches[0] && isArabicEmail(matches[0])))) {
    throw new AiError("This AI doesn't read Arabic. Here are the emails that match; a cloud AI from Settings can answer too.", "Failed");
  }
  const readable = provider.noArabic ? conversations.filter((item) => !isArabicEmail(item)) : conversations;
  // Nothing matched: the newest mail is a better guess than an empty prompt.
  const candidates = matches.length > 0 ? matches.filter((item) => readable.includes(item)).slice(0, MAX_EMAILS) : selectLatest(readable, 4);

  const budget = provider.batchChars - 1200;
  const emails: Conversation[] = [];
  const parts: string[] = [];

  // "What do I have next week?" needs every date more than any one email, so dates keep a share of the space.
  const dated = isTimeQuestion(question) ? datedConversations(readable, now) : [];
  let space = budget - Math.min(budget * 0.4, dated.length * 160);
  for (const item of candidates) {
    const text = formatEmail(item, emails.length + 1, Math.min(provider.perEmailChars, Math.max(400, space - 300)));
    if (emails.length > 0 && text.length > space) {
      break;
    }
    space -= text.length;
    emails.push(item);
    parts.push(text);
  }

  space = budget - parts.join("\n").length;
  for (const item of dated.filter((entry) => !emails.includes(entry))) {
    const line = dateLine(item, emails.length + 1, now);
    if (line.length > space) {
      break;
    }
    space -= line.length + 1;
    emails.push(item);
    parts.push(line);
  }

  const prompt = [
    todayLine(now),
    'Reply as {"answer":"...","emails":[1,2]}.',
    "",
    ...parts,
    "",
    ...(previous ? [`Previous question: ${oneLine(previous.question, 300)}`, `Previous answer: ${oneLine(previous.answer, 600)}`] : []),
    `Question: ${oneLine(question, 500)}`
  ].join("\n");

  const reply = await provider.generate({ system: ASK_SYSTEM, prompt, schema: askSchema, ...hooks });
  const parsed = parseJson(reply, askReply);
  const text = (parsed?.answer ?? (reply.includes("{") ? "" : reply)).trim();
  if (!text) {
    throw new AiError("The AI's answer wasn't in the expected format. Try again.", "BadOutput");
  }
  const cited = [...text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((match) => match[1]!.split(",").map(Number));
  const numbers = [...new Set([...(parsed?.emails ?? []), ...cited])].filter((n) => n >= 1 && n <= emails.length);
  return { answer: text.replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, "").slice(0, 1500), refs: [...new Set(numbers.map((n) => emails[n - 1]!.id))] };
}
