import type { MailMessage } from "../types";

export function normalizeMessageFields(message: MailMessage): MailMessage {
  const combined = `${message.sender} ${message.subject} ${message.preview}`;
  const headerMatch = combined.match(/\bFrom\s+(.{2,120}?),\s*Subject\s+(.{4,180}?)(?:\s+(?:To|Cc|Sent|Received|This message|However|Course Name|Dear|Kindly|Please)\b|$)/i);

  if (!headerMatch) {
    return { ...message, sender: cleanSender(message.sender), subject: cleanSubject(message.subject) };
  }

  return { ...message, sender: cleanSender(headerMatch[1] ?? message.sender), subject: cleanSubject(headerMatch[2] ?? message.subject) };
}

export function cleanSender(value: string) {
  return value
    .replace(/^\s*From\s+/i, "")
    .replace(/,\s*Subject\b.*$/i, "")
    .replace(/<[^>]+>/g, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim() || "GUC Mail";
}

export function cleanSubject(value: string) {
  return value
    .replace(/^\s*Subject\s+/i, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .replace(/\b(To|Cc|Sent):\s.*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || "Visible mail item";
}

export function isDraftMessage(message: MailMessage) {
  return [message.sender, message.subject, message.preview].some((value) => /^\s*\[?draft\]?\b/i.test(value));
}
