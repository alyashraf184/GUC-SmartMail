export type MailCategory =
  | "academics"
  | "extracurriculars"
  | "languageCenters"
  | "internships"
  | "other";

export type SenderRole = "professor" | "ta" | "administration" | "official" | "activity" | "marketing" | "unknown";
export type DeadlineRisk = "none" | "low" | "medium" | "high" | "critical";

export type MailDeadline = {
  label: string;
  dateText: string;
  risk: DeadlineRisk;
};

export type MailMessage = {
  id: string;
  subject: string;
  sender: string;
  senderAddress?: string;
  receivedAt: string;
  preview: string;
  body?: string;
  isRead?: boolean;
  hasAttachments?: boolean;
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
