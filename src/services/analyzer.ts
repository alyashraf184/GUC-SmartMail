import type { MailCategory, MailMessage, SmartMailItem } from "../types";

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

export function analyzeMessages(messages: MailMessage[]): SmartMailItem[] {
  return messages
    .map((message) => analyzeMessage(message))
    .sort((a, b) => b.importanceScore - a.importanceScore);
}

function analyzeMessage(message: MailMessage): SmartMailItem {
  const text = `${message.subject} ${message.sender} ${message.preview} ${message.body ?? ""}`;
  const reasons: string[] = [];
  let score = message.isRead ? 0 : 10;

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

  const urgencyScore = Math.max(0, Math.min(100, score + recencyBoost(message.receivedAt)));
  const importanceScore = Math.max(0, Math.min(100, urgencyScore));
  const category = chooseCategory(text, importanceScore);

  return {
    ...message,
    category,
    importanceScore,
    urgencyScore,
    summary: summarize(message),
    actionItems: extractActionItems(text),
    reasons: [...new Set(reasons)].slice(0, 4)
  };
}

function chooseCategory(text: string, score: number): MailCategory {
  if (/\b(reply|respond|send|confirm|signature|form|action required)\b/i.test(text)) {
    return "needsReply";
  }
  if (/\b(deadline|due|submit|submission|11:59|midnight)\b/i.test(text)) {
    return "deadline";
  }
  if (score >= 70 || /\b(urgent|important|missing|blocked)\b/i.test(text)) {
    return "urgent";
  }
  if (/\b(quiz|exam|assignment|project|lab|lecture|class|course)\b/i.test(text)) {
    return "academic";
  }
  if (/\b(newsletter|event|club|booth|volunteer|survey)\b/i.test(text)) {
    return "announcement";
  }
  return "lowPriority";
}

function summarize(message: MailMessage): string {
  const preview = (message.body || message.preview).replace(/\s+/g, " ").trim();
  if (!preview) {
    return "No preview was available for this message.";
  }
  return preview.length > 145 ? `${preview.slice(0, 142)}...` : preview;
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
