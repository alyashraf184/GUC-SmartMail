import type { DeadlineRisk, MailCategory, MailDeadline, MailMessage, SenderRole, SmartMailItem } from "../types";
import { summarizeMail } from "./summarizer";

const dateToken =
  "(?:today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)(?:\\s+\\d{2,4})?|(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{2,4})?|\\d{1,2}:\\d{2}\\s?(?:am|pm)?|11:59\\s?(?:pm)?|midnight)";
const dateTokenPattern = new RegExp(dateToken, "i");

const keywordWeights: Array<[RegExp, number, string]> = [
  [new RegExp(`\\b(deadline|due|by|before|until)\\b[^.?!]{0,80}\\b${dateToken}\\b`, "i"), 32, "deadline language"],
  [/\b(quiz|exam|midterm|final|assignment|project|lab|report)\b/i, 24, "academic assessment"],
  [/\b(action required|required|urgent|important|missing|avoid|blocked)\b/i, 28, "requires attention"],
  [/\b(reply(?!\s+all)|respond|send|confirm|signature|form|submit)\b/i, 18, "needs a response"],
  [/\b(postponed|moved|changed|rescheduled|cancelled)\b/i, 14, "schedule change"],
  [/\b(course offering|courses offering|course schedule|exam schedule|exam dates)\b/i, -10, "informational schedule"],
  [/\b(internship|internships|summer internship|career|scad|opportunity|opportunities)\b/i, -16, "career announcement"],
  [/\b(newsletter|booths|club|event|volunteer|survey|photoshooting|gym classes)\b/i, -18, "bulk announcement"]
];

const senderWeights: Array<[RegExp, number, string]> = [
  [/(prof|dr\.|doctor|teaching assistant|ta\b)/i, 16, "academic sender"],
  [/(student affairs|registrar|department|faculty)/i, 14, "official sender"],
  [/(scad|onspot|notion|github|jetbrains)/i, -16, "bulk sender"],
  [/(events|newsletter|club)/i, -12, "event or newsletter sender"]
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

const deadlinePatterns = [
  new RegExp(`\\b(?:deadline|due)\\b[^.?!]{0,60}\\b(?:is|on|by|before|until|:)?\\s*(${dateToken})`, "gi"),
  new RegExp(`\\b(?:before|by|until)\\s+(${dateToken})`, "gi"),
  new RegExp(`\\b(submit|send|upload|fill|complete|register|confirm|reply(?!\\s+all))\\b[^.?!]{0,90}\\b(?:by|before|until|due)\\s+(${dateToken})`, "gi")
];

const deadlineLabelPattern = new RegExp(`\\b(submit|send|upload|fill|complete|register|confirm|reply(?!\\s+all))\\b[^.?!]{0,90}\\b(by|before|until|due)\\b[^.?!]{0,45}\\b${dateToken}\\b`, "i");

export function analyzeMessages(messages: MailMessage[]): SmartMailItem[] {
  return messages
    .map((message) => analyzeMessage(message))
    .sort((a, b) => b.importanceScore - a.importanceScore);
}

function analyzeMessage(message: MailMessage): SmartMailItem {
  const text = cleanAnalysisText(`${message.subject} ${message.sender} ${message.preview} ${message.body ?? ""}`);
  const reasons: string[] = [];
  const senderRole = detectSenderRole(message.sender, message.senderAddress ?? "", text);
  const professorImportanceScore = roleWeights[senderRole];
  const deadlines = extractDeadlines(text);
  const courses = extractCourses(text);
  const isDraft = isDraftMessage(message);
  let score = message.isRead ? 0 : 10;

  score += professorImportanceScore;
  if (senderRole !== "unknown") {
    reasons.push(roleReason(senderRole));
  }

  for (const [pattern, weight, reason] of keywordWeights) {
    if (pattern.test(text)) {
      score += weight;
      reasons.push(reason);
    }
  }

  for (const [pattern, weight, reason] of senderWeights) {
    if (pattern.test(message.sender) || pattern.test(message.senderAddress ?? "")) {
      score += weight;
      reasons.push(reason);
    }
  }

  if (message.hasAttachments) {
    score += 6;
    reasons.push("has attachment");
  }

  if (deadlines.some((deadline) => deadline.risk === "critical")) {
    score += 28;
    reasons.push("critical deadline");
  } else if (deadlines.some((deadline) => deadline.risk === "high")) {
    score += 18;
    reasons.push("near deadline");
  }

  if (courses.length > 0) {
    score += 8;
    reasons.push("course match");
  }

  if (isBulkBoilerplate(text) && deadlines.length === 0) {
    score -= 24;
    reasons.push("bulk boilerplate");
  }

  if (isDraft) {
    score -= 45;
    reasons.push("draft message");
  }

  const urgencyScore = Math.max(0, Math.min(100, score + recencyBoost(message.receivedAt)));
  const importanceScore = Math.max(0, Math.min(100, urgencyScore));
  const category = chooseCategory(message, text, courses, isDraft);

  return {
    ...message,
    category,
    importanceScore,
    urgencyScore,
    professorImportanceScore,
    senderRole,
    summary: summarizeMail(message),
    actionItems: extractActionItems(text),
    deadlines,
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

function extractActionItems(text: string): string[] {
  const actions = [
    /\bsubmit\b[^.?!]*/i,
    /\breply(?!\s+all)\b[^.?!]*/i,
    /\brespond\b[^.?!]*/i,
    /\bsend\b[^.?!]{0,120}(resume|portfolio|form|signature|confirmation|email|file|attachment)[^.?!]*/i,
    /\bconfirm\b[^.?!]*/i,
    /\bsignature\b[^.?!]*/i
  ]
    .map((pattern) => text.match(pattern)?.[0])
    .filter((value): value is string => Boolean(value))
    .filter((value) => !isNoisyAction(value))
    .map((value) => sentenceCase(value.trim()));

  return [...new Set(actions)].slice(0, 3);
}

function detectSenderRole(sender: string, address: string, text: string): SenderRole {
  if (/\b(prof|professor|dr\.?|doctor)\b/i.test(sender)) {
    return "professor";
  }
  if (/\b(teaching assistant|assistant|ta\b|tutorial)\b/i.test(sender)) {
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

function extractCourses(text: string): string[] {
  return Array.from(text.matchAll(/\b([A-Z]{2,5}\s?-?\s?\d{3,4}[A-Z]?)\b/g))
    .map((match) => match[1].replace(/\s|-/g, " ").replace(/\s+/g, " ").toUpperCase())
    .filter((course, index, values) => values.indexOf(course) === index)
    .slice(0, 4);
}

function extractDeadlines(text: string): MailDeadline[] {
  const matches = deadlinePatterns.flatMap((pattern) => {
    pattern.lastIndex = 0;
    return Array.from(text.matchAll(pattern));
  });

  return matches
    .map((match) => {
      const dateText = (match[2] ?? match[1] ?? match[0]).trim();
      return {
        label: inferDeadlineLabel(text),
        dateText,
        risk: riskForDateText(dateText)
      };
    })
    .filter((deadline) => dateTokenPattern.test(deadline.dateText))
    .filter((deadline, index, values) => values.findIndex((item) => item.dateText.toLowerCase() === deadline.dateText.toLowerCase()) === index)
    .slice(0, 3);
}

function inferDeadlineLabel(text: string) {
  const action = text.match(deadlineLabelPattern)?.[0];
  return action ? sentenceCase(action.trim()) : "Deadline";
}

function riskForDateText(value: string): DeadlineRisk {
  const lower = value.toLowerCase();
  if (/today|11:59|midnight/.test(lower)) {
    return "critical";
  }
  if (/tomorrow/.test(lower)) {
    return "high";
  }
  if (/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.test(value)) {
    return "medium";
  }
  return "low";
}

function recencyBoost(receivedAt: string): number {
  const hours = (Date.now() - new Date(receivedAt).getTime()) / 36e5;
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

function cleanAnalysisText(value: string): string {
  return value
    .replace(/\b(Collapse messages|Expanded Message Contents|Message Contents|Expanded|Show trimmed content)\b/gi, " ")
    .replace(/\breply all\b(?:\s*\|\s*)?/gi, " ")
    .replace(/\bdo not reply\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isDraftMessage(message: MailMessage): boolean {
  return /^\s*\[?draft\]?/i.test(message.subject) || /^\s*\[?draft\]?/i.test(message.sender) || /\bDraft\b/i.test(message.preview);
}

function isNoisyAction(value: string): boolean {
  return /\b(before accepting|before applying|review all details|click here|do not reply|unsubscribe|privacy policy|terms|posted based on|without any responsibility|without any liability)\b/i.test(value);
}

function isBulkBoilerplate(text: string): boolean {
  return /\b(before accepting any offer|before applying to any opportunity|all shared opportunities|posted based on|without any responsibility|without any liability|disclaimer)\b/i.test(text);
}
