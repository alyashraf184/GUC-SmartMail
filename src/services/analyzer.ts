import type { DeadlineRisk, MailCategory, MailChange, MailDeadline, MailMessage, SenderRole, SmartMailItem, UserProfile } from "../types";
import { hasArabic, toEnglishHints } from "./arabic";
import { settleChanges } from "./changes";
import { extractDeadlines } from "./deadlines";
import { summarizeMail } from "./summarizer";
import { cleanMailText } from "./mailText";
import { splitSentences } from "./sentences";
import { isDraftMessage } from "./mailNormalization";

const keywordWeights: Array<[RegExp, number, string]> = [
  [/\b(quiz|exam|midterm|final|assignment|project|lab|report)\b/i, 24, "academic assessment"],
  [/\b(action required|required|urgent|important|missing|avoid|blocked)\b/i, 28, "requires attention"],
  [/\b(reply(?!\s+all)|respond|send|confirm|signature|form|submit)\b/i, 18, "needs a response"],
  [/\b(postponed|moved|changed|rescheduled|cancelled)\b/i, 14, "schedule change"],
  [/\b(course offering|courses offering|course schedule|exam schedule|exam dates)\b/i, -10, "informational schedule"],
  [/\b(internship|internships|summer internship|career|scad|opportunity|opportunities)\b/i, -16, "career announcement"],
  [/\b(newsletter|booths|club|event|volunteer|survey|photoshooting|gym classes)\b/i, -18, "bulk announcement"]
];

const senderWeights: Array<[RegExp, number, string]> = [
  [/\b(?:prof|professor|dr|doctor|teaching assistant|ta|eng)\b/i, 16, "academic sender"],
  [/\b(?:student affairs|registrar|department|faculty)\b/i, 14, "official sender"],
  [/\b(?:scad|onspot|notion|github|jetbrains)\b/i, -16, "bulk sender"],
  [/\b(?:events?|newsletter|club)\b/i, -12, "event or newsletter sender"]
];

const roleWeights: Record<SenderRole, number> = {
  professor: 34,
  ta: 26,
  administration: 24,
  official: 8,
  activity: -14,
  marketing: -22,
  unknown: 0
};

export type AnalyzeOptions = {
  /** Current time; defaults to Date.now(). */
  now?: number;
  /** Fixed UTC offset in minutes for date parsing (tests). Defaults to local time. */
  timezoneOffset?: number;
  /** The user's own courses and sender preferences. */
  profile?: UserProfile;
  /** True for a date the user removed: it no longer counts for ranking, tasks or the date list. */
  isDismissed?: (messageId: string, deadline: MailDeadline) => boolean;
};

export function analyzeMessages(messages: MailMessage[], options: AnalyzeOptions = {}): SmartMailItem[] {
  const now = options.now ?? Date.now();
  const profile = normalizeProfile(options.profile);
  // Two passes: dates first, across all mail, so a newer email can replace a date before anything is ranked by it.
  const read = messages.map((message) => {
    const text = toEnglishHints(cleanMailText(`${message.subject} ${message.sender} ${message.preview} ${message.body ?? ""}`));
    return {
      message,
      text,
      courses: extractCourses(text),
      // Line breaks matter here: they keep a date in one line away from a "submit" in the next.
      deadlines: extractDeadlines(`${message.subject}\n\n${message.body || message.preview}`, {
        receivedAt: message.receivedAt,
        now,
        subject: message.subject,
        timezoneOffset: options.timezoneOffset
      }).map((deadline) => (options.isDismissed?.(message.id, deadline) ? { ...deadline, dismissed: true, risk: "none" as const } : deadline))
    };
  });
  const settled = settleChanges(read);
  return read
    .map((mail, index) => analyzeMessage({ ...mail, ...settled[index]! }, now, profile))
    .sort((a, b) => b.priorityScore - a.priorityScore);
}

type ReadMail = { message: MailMessage; text: string; courses: string[]; deadlines: MailDeadline[]; change?: MailChange };

function analyzeMessage({ message, text, courses, deadlines, change }: ReadMail, now: number, profile: UserProfile): SmartMailItem {
  const reasons: string[] = [];
  const senderRole = detectSenderRole(toEnglishHints(message.sender), message.senderAddress ?? "", text);
  const professorImportanceScore = roleWeights[senderRole];
  const upcoming = deadlines.filter((deadline) => deadline.risk !== "none");
  const isDraft = isDraftMessage(message);

  // Importance: who sent it and what it is about.
  let importance = professorImportanceScore;
  if (senderRole !== "unknown") {
    reasons.push(roleReason(senderRole));
  }

  for (const [pattern, weight, reason] of keywordWeights) {
    if (pattern.test(text)) {
      importance += weight;
      reasons.push(reason);
    }
  }

  for (const [pattern, weight, reason] of senderWeights) {
    if (pattern.test(message.sender) || pattern.test(message.senderAddress ?? "")) {
      importance += weight;
      reasons.push(reason);
    }
  }

  if (message.importance === "High") {
    importance += 8;
    reasons.push("marked high importance");
  }

  if (message.hasAttachments) {
    importance += 6;
    reasons.push("has attachment");
  }

  if (courses.length > 0) {
    importance += 8;
    reasons.push("course match");
  }

  if (isBulkBoilerplate(text) && upcoming.length === 0) {
    importance -= 24;
    reasons.push("bulk boilerplate");
  }

  const senderText = `${message.sender} ${message.senderAddress ?? ""}`.toLowerCase();
  const isVip = profile.vipSenders.some((entry) => senderText.includes(entry));
  const isMuted = !isVip && profile.mutedSenders.some((entry) => senderText.includes(entry));

  if (courses.some((course) => profile.courses.includes(course))) {
    importance += 22;
    reasons.unshift("your course");
  }

  if (isVip) {
    importance += 25;
    reasons.unshift("VIP sender");
  }

  // Urgency: how soon something has to happen.
  let urgency = message.isRead ? 0 : 10;
  const nextDeadline = upcoming.filter((deadline) => deadline.kind === "deadline").sort(byDue)[0];
  const nextEvent = upcoming.filter((deadline) => deadline.kind === "event").sort(byDue)[0];

  if (nextDeadline) {
    urgency += 30 + riskUrgency[nextDeadline.risk];
    reasons.unshift(nextDeadline.risk === "critical" ? "due within a day" : nextDeadline.risk === "high" ? "due within 3 days" : "has a deadline");
  }

  if (nextEvent && (nextEvent.risk === "critical" || nextEvent.risk === "high")) {
    urgency += 15;
    reasons.unshift("event soon");
  }

  urgency += recencyBoost(message.receivedAt, now);

  if (isDraft) {
    importance -= 45;
    urgency = 0;
    reasons.push("draft message");
  }

  if (isMuted) {
    importance -= 60;
    urgency = Math.round(urgency * 0.3);
    reasons.unshift("muted sender");
  }

  const importanceScore = clampScore(importance);
  const urgencyScore = clampScore(urgency);
  const priorityScore = clampScore(Math.round(importanceScore * 0.6 + urgencyScore * 0.4));
  const category = chooseCategory(message, text, courses, isDraft);

  return {
    ...message,
    category,
    importanceScore,
    urgencyScore,
    priorityScore,
    professorImportanceScore,
    senderRole,
    summary: summarizeMail(message),
    actionItems: extractActionItems(message),
    deadlines,
    ...(change ? { change } : {}),
    courses,
    reasons: [...new Set(reasons)].slice(0, 4)
  };
}

function chooseCategory(message: MailMessage, text: string, courses: string[], isDraft = false): MailCategory {
  const sourceText = `${message.sender} ${message.senderAddress ?? ""} ${message.subject} ${text}`;
  if (isDraft) {
    return "other";
  }

  if (/\binternship(s)?\b|\bsummer internship\b|\bintern\b/i.test(sourceText)) {
    return "internships";
  }

  if (/\bguc notification system\b/i.test(sourceText)) {
    return "academics";
  }

  if (/\b(english|german)\s+(centre|center)\b|\b(english|german)\s+(course|exam|placement|language)\b/i.test(sourceText)) {
    return "languageCenters";
  }

  if (/\b(scad|onspot|music academy)\b/i.test(sourceText)) {
    return "extracurriculars";
  }

  if (courses.length > 0 || /\b(quiz|exam|assignment|project|lab|lecture|class|course|midterm|final)\b/i.test(text)) {
    return "academics";
  }

  if (/\b(event|club|booth|volunteer|survey|photoshooting|gym classes|competition|trip)\b/i.test(text)) {
    return "extracurriculars";
  }

  return "other";
}

const actionPatterns = [
  /\bsubmit\b.*/i,
  /\bupload\b.*/i,
  /\breply(?!\s+all)\b.*/i,
  /\brespond\b.*/i,
  /\bsend\b.*\b(?:resume|cv|portfolio|form|signature|confirmation|email|file|attachment|report)\b.*/i,
  /\bconfirm\b.*/i,
  /\b(?:register|apply|sign up)\b(?=.*\b(?:by|before|until|till|no later than|through|via|here|link|now)\b).*/i,
  /\bfill (?:in|out)\b.*/i,
  /\bsignature\b.*/i,
  // "Lab 5 should be uploaded before Sunday" has no command in it, so the whole sentence is the task.
  /^.*\b(?:should|must|needs? to|ha(?:s|ve) to) be (?:uploaded|submitted|handed in|delivered|sent|signed)\b.*/i
];

/** What the email asks for, one per sentence, in the sender's words. The subject only counts when the body asks for nothing. */
function extractActionItems(message: MailMessage): string[] {
  const from = (text: string) =>
    splitSentences(text)
      .map((sentence) => sentence.text.replace(/[.!?؟\s]+$/, ""))
      .map((sentence) => {
        const found = actionPatterns.map((pattern) => toEnglishHints(sentence).match(pattern)?.[0]).find(Boolean);
        // In Arabic the rules only see hints, so the task is the whole original sentence.
        return found && hasArabic(sentence) ? sentence : found;
      })
      .filter((action): action is string => Boolean(action) && /\s/.test(action!) && !isNoisyAction(action!))
      .map((action) => sentenceCase(action.trim()));

  const body = from(message.body || message.preview);
  return [...new Set(body.length > 0 ? body : from(message.subject))].slice(0, 3);
}

function detectSenderRole(sender: string, address: string, text: string): SenderRole {
  if (/\b(?:prof|professor|dr|doctor)\b/i.test(sender)) {
    return "professor";
  }
  if (/\b(?:teaching assistant|ta|eng|engineer|tutorial)\b/i.test(sender)) {
    return "ta";
  }
  if (/\b(student affairs|registrar|department|faculty|admin|office)\b/i.test(`${sender} ${address}`)) {
    return "administration";
  }
  if (/\b(club|student activity|event|booth|competition|trip)\b/i.test(`${sender} ${text}`)) {
    return "activity";
  }
  if (/\b(scad|onspot|notion|github|jetbrains|newsletter|marketing|discount|offer|promo|gym|internship)\b/i.test(`${sender} ${text}`)) {
    return "marketing";
  }
  if (/@([\w.-]+\.)?guc\.edu\.eg$/i.test(address) || /\b(centre|center|notification system|career|careers|english|german)\b/i.test(sender)) {
    return "official";
  }
  return "unknown";
}

function roleReason(role: SenderRole) {
  return {
    professor: "professor signal",
    ta: "TA signal",
    administration: "administration",
    official: "official sender",
    activity: "student activity",
    marketing: "marketing",
    unknown: "unknown sender"
  }[role];
}

/** Uppercase words that look like course prefixes but are not ("FALL 2026", "ROOM 204"). */
const notCoursePrefixes = /^(?:FALL|SPRING|SUMMER|WINTER|ROOM|HALL|BLDG|YEAR|PAGE|TEAM|GATE|LEVEL|FLOOR|BUS|COVID|CODE|PIN|OTP|REF|NO|PM|AM|GMT|UTC|EET|ISO|ID|TEL|EXT)\b/;

function extractCourses(text: string): string[] {
  return Array.from(text.matchAll(/\b([A-Z]{2,5}\s?-?\s?\d{3,4}[A-Z]?)\b/g))
    .map((match) => (match[1] ?? "").replace(/\s|-/g, " ").replace(/\s+/g, " ").toUpperCase())
    .map((course) => course.replace(/^([A-Z]+)(\d)/, "$1 $2"))
    .filter((course) => !notCoursePrefixes.test(course) && !/ (?:19|20)\d{2}$/.test(course))
    .filter((course, index, values) => values.indexOf(course) === index)
    .slice(0, 4);
}

export function normalizeCourseCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().replace(/^([A-Z]+)\s*(\d)/, "$1 $2");
}

function normalizeProfile(profile: UserProfile | undefined): UserProfile {
  const clean = (values: string[] | undefined) => (values ?? []).map((value) => value.trim().toLowerCase()).filter(Boolean);
  return {
    courses: (profile?.courses ?? []).map(normalizeCourseCode).filter(Boolean),
    vipSenders: clean(profile?.vipSenders),
    mutedSenders: clean(profile?.mutedSenders),
    ignoredSenders: profile?.ignoredSenders ?? [],
    ignoreMusic: profile?.ignoreMusic ?? false
  };
}

const riskUrgency: Record<DeadlineRisk, number> = { critical: 45, high: 30, medium: 15, low: 0, none: 0 };

function byDue(a: MailDeadline, b: MailDeadline) {
  return Date.parse(a.due ?? "") - Date.parse(b.due ?? "");
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, value));
}

function recencyBoost(receivedAt: string, now: number): number {
  const hours = (now - new Date(receivedAt).getTime()) / 36e5;
  if (Number.isNaN(hours)) {
    return 0;
  }
  if (hours <= 12) {
    return 14;
  }
  if (hours <= 48) {
    return 8;
  }
  if (hours <= 168) {
    return 3;
  }
  return 0;
}

function sentenceCase(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

function isNoisyAction(value: string): boolean {
  return /\b(before accepting|before applying|review all details|click here|do not reply|unsubscribe|privacy policy|terms|posted based on|without any responsibility|without any liability)\b/i.test(value);
}

function isBulkBoilerplate(text: string): boolean {
  return /\b(before accepting any offer|before applying to any opportunity|all shared opportunities|posted based on|without any responsibility|without any liability|disclaimer)\b/i.test(text);
}
