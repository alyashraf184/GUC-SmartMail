export type MailCategory =
  | "academics"
  | "extracurriculars"
  | "languageCenters"
  | "internships"
  | "other";

export type SenderRole = "professor" | "ta" | "administration" | "official" | "activity" | "marketing" | "unknown";
export type DeadlineRisk = "none" | "low" | "medium" | "high" | "critical";

export type MailDeadline = {
  /** The sentence the date came from. */
  label: string;
  /** The date as written in the email. */
  dateText: string;
  risk: DeadlineRisk;
  /** "deadline" = something to do by then; "event" = something happening then. */
  kind?: "deadline" | "event";
  /** Resolved ISO date. */
  due?: string;
  /** False when the email gave only a day ("due Thursday"). */
  hasTime?: boolean;
  /** The email says this will not happen. */
  cancelled?: boolean;
  /** A newer email gave a new date for the same thing. */
  replaced?: boolean;
  /** The student said this date is wrong or not for them. */
  dismissed?: boolean;
  /** The new date, when `replaced` by one. */
  movedTo?: MailDeadline;
};

/** An announcement that something was postponed, moved, extended or cancelled. */
export type MailChange = {
  kind: "postponed" | "moved" | "extended" | "cancelled";
  /** The sentence that says so. */
  sentence: string;
  /** The new date, when the email gives one. */
  next?: MailDeadline;
  /** The date it replaces, when an older email had it. */
  previous?: MailDeadline;
};

export type MailImportance = "Low" | "Normal" | "High";

export type MailMessage = {
  /** Exchange ItemId: stable and unique per message. */
  id: string;
  /** Exchange ChangeKey: changes whenever the item changes (for example, read state). */
  changeKey?: string;
  conversationId?: string;
  subject: string;
  sender: string;
  senderAddress?: string;
  /** ISO timestamp taken from Exchange, never inferred. */
  receivedAt: string;
  preview: string;
  /** Plain-text body with quoted reply history removed. */
  body?: string;
  isRead?: boolean;
  hasAttachments?: boolean;
  importance?: MailImportance;
  /** True for meeting requests, cancellations and responses. */
  isMeeting?: boolean;
  webLink?: string;
};

export type SmartMailItem = MailMessage & {
  category: MailCategory;
  /** Who sent it and what it is about (0-100). */
  importanceScore: number;
  /** How soon something has to happen (0-100). */
  urgencyScore: number;
  /** Blend used for ranking (0-100). */
  priorityScore: number;
  professorImportanceScore: number;
  senderRole: SenderRole;
  summary: string;
  actionItems: string[];
  deadlines: MailDeadline[];
  /** Set when this email changes something announced earlier. */
  change?: MailChange;
  courses: string[];
  reasons: string[];
};

export type AnalysisWindow = 25 | 50 | 100 | 250 | "all";

/** Personal preferences that tune ranking. Stored in browser sync storage; contains no mail. */
export type UserProfile = {
  /** Course codes the user is enrolled in, e.g. "CSEN 704". */
  courses: string[];
  /** Sender names or addresses (or parts of them) to always rank higher. */
  vipSenders: string[];
  /** Sender names or addresses (or parts of them) to always rank lower. */
  mutedSenders: string[];
  /** Sender names or addresses (or parts of them) whose mail is hidden everywhere. */
  ignoredSenders: string[];
  /** Hide emails about music (concerts, bands, choirs). */
  ignoreMusic: boolean;
};
