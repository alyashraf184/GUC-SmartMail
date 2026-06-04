import type { DeadlineRisk, MailCategory, MailDeadline, MailMessage, SenderRole, SmartMailItem } from "../types";
import { summarizeMail } from "./summarizer";

const keywordWeights: Array<[RegExp, number, string]> = [
  [/\b(deadline|due|submit|submission|by\s+\w+day|11:59|midnight)\b/i, 32, "deadline language"],
  [/\b(quiz|exam|midterm|final|assignment|project|lab|report)\b/i, 24, "academic assessment"],
  [/\b(action required|required|urgent|important|missing|avoid|blocked)\b/i, 28, "requires attention"],
  [/\b(reply|respond|send|confirm|signature|form)\b/i, 18, "needs a response"],
  [/\b(postponed|moved|changed|rescheduled|cancelled)\b/i, 14, "schedule change"],
  [/\b(newsletter|booths|club|event|volunteer|survey)\b/i, -18, "bulk announcement"]
];

const senderWeights: Array<[RegExp, number, string]> = [
  [/(prof|dr\.|doctor|teaching assistant|ta\b)/i, 16, "academic sender"],
  [/(student affairs|registrar|department|faculty)/i, 14, "official sender"],
  [/(events|newsletter|club)/i, -12, "event or newsletter sender"]
];

const roleWeights: Record<SenderRole, number> = {
  professor: 34,
  ta: 26,
  administration: 24,
  activity: -14,
  marketing: -22,
  unknown: 0
};

export function analyzeMessages(messages: MailMessage[]): SmartMailItem[] {
  return messages
    .map((message) => analyzeMessage(message))
    .sort((a, b) => b.importanceScore - a.importanceScore);
}

function analyzeMessage(message: MailMessage): SmartMailItem {
  const text = `${message.subject} ${message.sender} ${message.preview} ${message.body ?? ""}`;
  const reasons: string[] = [];
  const senderRole = detectSenderRole(text, message.senderAddress ?? "");
  const professorImportanceScore = roleWeights[senderRole];
  const deadlines = extractDeadlines(text);
  const courses = extractCourses(text);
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

  const urgencyScore = Math.max(0, Math.min(100, score + recencyBoost(message.receivedAt)));
  const importanceScore = Math.max(0, Math.min(100, urgencyScore));
  const category = chooseCategory(text, importanceScore, deadlines, courses);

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

function chooseCategory(text: string, score: number, deadlines: MailDeadline[], courses: string[]): MailCategory {
  if (/\b(reply|respond|send|confirm|signature|form|action required)\b/i.test(text)) {
    return "needsReply";
  }
  if (deadlines.length > 0 || /\b(deadline|due|submit|submission|11:59|midnight)\b/i.test(text)) {
    return "deadline";
  }
  if (score >= 70 || /\b(urgent|important|missing|blocked)\b/i.test(text)) {
    return "urgent";
  }
  if (courses.length > 0 || /\b(quiz|exam|assignment|project|lab|lecture|class|course)\b/i.test(text)) {
    return "academic";
  }
  if (/\b(newsletter|event|club|booth|volunteer|survey)\b/i.test(text)) {
    return "announcement";
  }
  return "lowPriority";
}

function extractActionItems(text: string): string[] {
  const actions = [
    /\bsubmit\b[^.?!]*/i,
    /\breply\b[^.?!]*/i,
    /\brespond\b[^.?!]*/i,
    /\bsend\b[^.?!]*/i,
    /\bconfirm\b[^.?!]*/i,
    /\bsignature\b[^.?!]*/i
  ]
    .map((pattern) => text.match(pattern)?.[0])
    .filter((value): value is string => Boolean(value))
    .map((value) => sentenceCase(value.trim()));

  return [...new Set(actions)].slice(0, 3);
}

function detectSenderRole(text: string, address: string): SenderRole {
  if (/\b(prof|professor|dr\.?|doctor)\b/i.test(text) || /@(guc\.edu\.eg)$/i.test(address)) {
    return "professor";
  }
  if (/\b(teaching assistant|assistant|ta\b|tutorial)\b/i.test(text)) {
    return "ta";
  }
  if (/\b(student affairs|registrar|department|faculty|admin|office)\b/i.test(text)) {
    return "administration";
  }
  if (/\b(club|student activity|event|booth|competition|trip)\b/i.test(text)) {
    return "activity";
  }
  if (/\b(newsletter|marketing|discount|offer|promo|gym)\b/i.test(text)) {
    return "marketing";
  }
  return "unknown";
}

function roleReason(role: SenderRole) {
  return {
    professor: "professor signal",
    ta: "TA signal",
    administration: "administration",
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
  const matches = [
    ...text.matchAll(/\b(?:deadline|due|before|by|until)\s+([A-Za-z]+(?:day)?|\d{1,2}\/\d{1,2}|11:59|midnight|tomorrow|today)/gi),
    ...text.matchAll(/\b(11:59\s?(?:pm)?|midnight|tomorrow|today|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi)
  ];

  return matches
    .map((match) => {
      const dateText = (match[1] ?? match[0]).trim();
      return {
        label: inferDeadlineLabel(text),
        dateText,
        risk: riskForDateText(dateText)
      };
    })
    .filter((deadline, index, values) => values.findIndex((item) => item.dateText === deadline.dateText) === index)
    .slice(0, 3);
}

function inferDeadlineLabel(text: string) {
  const action = text.match(/\b(submit|send|upload|fill|complete|register|reply)[^.?!]{0,70}/i)?.[0];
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
