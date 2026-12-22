import type { MailDeadline } from "../types";
import { toEnglishHints } from "./arabic";
import { isUpcoming } from "./deadlines";
import type { Conversation } from "./threads";

/** Words that say nothing about what is being asked. */
const stopWords = new Set(
  (
    "a about all am an and any are as at be been but by can could did do does email emails for from get got had has have how i if in is it its mail mails me my need new of on or our please say said show so tell that the their them there they this to up us was we were what when where which who whom why will with would you your much many " +
    // Words about time choose emails by their dates (see timeQuestion), not by an email that happens to say "this week".
    "today tonight tomorrow week weekend month next soon coming upcoming schedule date dates"
  ).split(" ")
);

/** Words students and staff use for the same thing. */
const synonyms = [
  ["exam", "midterm", "final", "test"],
  ["assignment", "homework", "hw", "project", "milestone"],
  ["grade", "mark", "result", "score"],
  ["lecture", "class", "tutorial", "session"],
  ["room", "hall", "venue", "location", "place"],
  ["cancel", "postpone", "move", "reschedule", "change"],
  ["internship", "job", "career", "training"],
  ["professor", "prof", "dr", "doctor"],
  ["due", "deadline", "submit", "submission", "hand", "upload"],
  ["register", "registration", "enroll", "sign"]
];
const sameMeaning = new Map(synonyms.flatMap((group) => group.map((word) => [word, group] as const)));

/** Questions about time are answered by dates, even when no word matches. */
const timeQuestion = /\b(?:today|tonight|tomorrow|week|weekend|month|due|deadlines?|upcoming|coming|next|soon|schedule|when|dates?)\b|اليوم|بكرة|بكره|غدا|الأسبوع|الاسبوع|موعد|ميعاد|متى|امتى/i;

/** Lower case, no ending: "quizzes" and "quiz", "cancelled" and "cancel" become the same word. */
function stem(word: string) {
  return word.length <= 4 ? word.replace(/s$/, "") : word.replace(/zzes$/, "z").replace(/(?:ies)$/, "y").replace(/(?:l?led|ling|ed|ing|es|s|e)$/, "");
}

function wordsOf(text: string) {
  // Arabic words the rules know become English ones on both sides, so either language finds the other.
  return toEnglishHints(text)
    .toLowerCase()
    .replace(/\b([a-z]{2,5})[\s-]?(\d{3,4})\b/g, "$1$2 $1 $2") // "CSEN 704", "csen704" and plain "704" all match
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const stemmedMeaning = new Map([...sameMeaning].map(([word, group]) => [stem(word), group.map(stem)]));

const WEEK = 7 * 24 * 36e5;

export function isTimeQuestion(question: string) {
  return timeQuestion.test(question);
}

/**
 * The conversations that fit a question best, best first. Plain word matching on this computer:
 * rare words count more, and a match in the subject, course or sender more than one in the text.
 */
export function searchMail(conversations: Conversation[], question: string, now: number): Conversation[] {
  const asked = [...new Set(wordsOf(question).filter((word) => !stopWords.has(word)).map(stem))];
  const aboutTime = isTimeQuestion(question);
  const documents = conversations.map((conversation) => {
    const emails = [conversation, ...conversation.earlier];
    return {
      conversation,
      title: new Set(emails.flatMap((email) => wordsOf(`${email.subject} ${email.sender} ${email.courses.join(" ")}`)).map(stem)),
      text: new Set(emails.flatMap((email) => wordsOf(email.body || email.preview)).map(stem))
    };
  });

  const words = asked.map((word) => {
    const spread = documents.filter((document) => document.title.has(word) || document.text.has(word)).length;
    return { word, variants: stemmedMeaning.get(word) ?? [word], rarity: Math.log(1 + documents.length / (1 + spread)) };
  });
  const everything = words.reduce((sum, { rarity }) => sum + rarity, 0) || 1;

  const scored = documents.map(({ conversation, title, text }) => {
    let score = 0;
    let covered = 0;
    words.forEach(({ word, variants, rarity }) => {
      const found = (inside: Set<string>) => (inside.has(word) ? 1 : variants.some((variant) => inside.has(variant)) ? 0.6 : 0);
      score += rarity * (3 * found(title) + found(text));
      covered += rarity * Math.max(found(title), found(text));
    });
    // "The thermodynamics exam" is not about every exam: an email has to fit the whole question to come first.
    score *= (covered / everything) ** 2;
    if (aboutTime && conversation.deadlines.some((deadline) => isUpcoming(deadline, now))) {
      // What the student must hand in comes before a club's event on the same day.
      score += 1 + conversation.priorityScore / 100;
    }
    // Between emails that fit about equally well, last week's quiz email is a better guess than last month's.
    const weeks = Math.max(0, now - Date.parse(conversation.receivedAt)) / WEEK;
    return { conversation, score: score * (1 + 0.35 * 0.5 ** weeks) };
  });

  return scored
    .filter(({ score }) => score > 0.5)
    .sort((a, b) => b.score - a.score || Date.parse(b.conversation.receivedAt) - Date.parse(a.conversation.receivedAt))
    .map(({ conversation }) => conversation);
}

export function upcomingOf(conversation: Conversation, now: number): Array<MailDeadline & { due: string }> {
  return conversation.deadlines.filter((deadline): deadline is MailDeadline & { due: string } => isUpcoming(deadline, now)).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
}
