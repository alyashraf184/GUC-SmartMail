import type { MailDeadline, SmartMailItem } from "../types";

/** One email and the earlier ones it follows up on, shown and summarized as a single thing. */
export type Conversation = SmartMailItem & {
  /** Stays the same when a new reply arrives, unlike the id of the newest email. */
  threadId: string;
  /** The other emails in the conversation, newest first. */
  earlier: SmartMailItem[];
};

const receivedAt = (item: SmartMailItem) => Date.parse(item.receivedAt);

/** Groups emails by Exchange's conversation id, newest conversation first. The newest email speaks for the group. */
export function groupThreads(items: SmartMailItem[]): Conversation[] {
  const threads = new Map<string, SmartMailItem[]>();
  [...items]
    .sort((a, b) => receivedAt(b) - receivedAt(a))
    .forEach((item) => {
      const id = item.conversationId ?? item.id;
      threads.set(id, [...(threads.get(id) ?? []), item]);
    });

  return [...threads].map(([threadId, emails]) => {
    const [latest, ...earlier] = emails as [SmartMailItem, ...SmartMailItem[]];
    if (earlier.length === 0) {
      return { ...latest, threadId, earlier };
    }
    // The strongest email sets the rank: a "thank you all" reply doesn't make the assignment above it unimportant.
    const strongest = emails.reduce((best, email) => (email.priorityScore > best.priorityScore ? email : best));
    return {
      ...latest,
      threadId,
      earlier,
      isRead: emails.every((email) => email.isRead !== false),
      hasAttachments: emails.some((email) => email.hasAttachments),
      category: strongest.category,
      senderRole: strongest.senderRole,
      reasons: strongest.reasons,
      priorityScore: strongest.priorityScore,
      importanceScore: strongest.importanceScore,
      urgencyScore: strongest.urgencyScore,
      change: emails.find((email) => email.change)?.change,
      courses: [...new Set(emails.flatMap((email) => email.courses))],
      deadlines: uniqueDeadlines(emails.flatMap((email) => email.deadlines)),
      actionItems: [...new Set(emails.flatMap((email) => email.actionItems))].slice(0, 4)
    };
  });
}

function uniqueDeadlines(deadlines: MailDeadline[]) {
  const seen = new Set<string>();
  return deadlines.filter((deadline) => {
    const key = `${deadline.kind}|${deadline.due}`;
    return seen.has(key) ? false : Boolean(seen.add(key));
  });
}

/** Finds a conversation by the id of any email in it: a saved brief may point to one that has had replies since. */
export function indexThreads(conversations: Conversation[]): Map<string, Conversation> {
  const index = new Map<string, Conversation>();
  conversations.forEach((conversation) => [conversation, ...conversation.earlier].forEach((email) => index.set(email.id, conversation)));
  return index;
}
