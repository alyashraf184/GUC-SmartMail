import type { MailMessage } from "../types";

export type ListOptions = {
  limit: number;
  signal?: AbortSignal;
};

export type BodyOptions = {
  signal?: AbortSignal;
  onBatch?: (done: number, total: number) => void;
};

/**
 * Where SmartMail gets mail from. Today that is GUC's on-premises OWA; if GUC moves to
 * Microsoft 365, a Graph-backed source can implement the same interface.
 */
export interface MailSource {
  /** Newest-first headers. Bodies are not included. */
  listRecent(options: ListOptions): Promise<MailMessage[]>;
  /** Full messages (with plain-text bodies) for the given ids. Never changes read state. */
  getBodies(ids: string[], options?: BodyOptions): Promise<Map<string, MailMessage>>;
}
