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
  importanceScore: number;
  urgencyScore: number;
  professorImportanceScore: number;
  senderRole: SenderRole;
  summary: string;
  actionItems: string[];
  deadlines: MailDeadline[];
  courses: string[];
  reasons: string[];
};

export type AnalysisWindow = 25 | 50 | 100 | 250 | "all";
