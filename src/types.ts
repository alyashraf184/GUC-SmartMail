export type MailCategory =
  | "urgent"
  | "deadline"
  | "needsReply"
  | "academic"
  | "announcement"
  | "lowPriority";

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
  summary: string;
  actionItems: string[];
  reasons: string[];
};

export type AnalysisWindow = 25 | 50 | 100 | 250;
