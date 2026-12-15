import type { MailSource } from "../mail/mailSource";
import type { MailCache } from "../store/mailCache";
import type { SettingsStore } from "./settings";

export type MailTabState =
  | { status: "connected"; tabId: number }
  | { status: "signedOut"; tabId: number }
  | { status: "missing" };

/**
 * Everything the side panel needs from the outside world. The extension provides a real
 * implementation; the dev preview provides one backed by fixtures.
 */
export type PanelEnv = {
  findMailTab(): Promise<MailTabState>;
  /** Opens (or focuses) GUC webmail. */
  openMailTab(tabId?: number): Promise<void>;
  createSource(tabId: number): MailSource;
  cache: MailCache;
  settings: SettingsStore;
  syncMeta: {
    getLastSyncedAt(): Promise<number | undefined>;
    setLastSyncedAt(at: number): Promise<void>;
  };
  /** Opens a message in OWA in a new tab. */
  openUrl(url: string): Promise<void>;
  /** Notifies when tabs change in a way that could affect the mail tab. Returns an unsubscribe. */
  onMailTabChange(listener: () => void): () => void;
};
