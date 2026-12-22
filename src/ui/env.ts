import type { DigestCache } from "../ai/brief";
import type { AiProvider } from "../ai/provider";
import type { MailSource } from "../mail/mailSource";
import type { ReminderPlan } from "../reminderStore";
import type { MailCache } from "../store/mailCache";
import type { PanelStore } from "../store/panelStore";
import type { Theme } from "../themePreference";
import type { AiSettings, SettingsStore } from "./settings";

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
    /** Whose mail is saved here (see `mailboxOf`). */
    getMailbox(): Promise<string | undefined>;
    setMailbox(mailbox: string | undefined): Promise<void>;
  };
  /** Tells GUC mail pages which theme to use; null means the system's. */
  saveTheme(choice: Theme | null): Promise<void>;
  /** Opens a message in OWA in a new tab. */
  openUrl(url: string): Promise<void>;
  /** AI digests per email, so regenerating a brief only sends new mail. */
  digestCache: DigestCache;
  /** The last brief, ticked tasks and dismissed dates, kept between visits. */
  panelStore: PanelStore;
  /** The configured AI, or null when AI is off. */
  createAiProvider(settings: AiSettings): AiProvider | null;
  /** Asks for access to a cloud provider's API. Call straight from a click: browsers require a user gesture. */
  requestAiPermission(settings: AiSettings): Promise<boolean>;
  /** The number on the toolbar button and, if allowed, notifications before a date. */
  reminders: {
    save(plan: ReminderPlan): Promise<void>;
    /** Asks the browser for notifications. Call straight from a click. */
    allow(): Promise<boolean>;
  };
  /** The keyboard shortcut that opens SmartMail, and the browser page that changes it. */
  shortcut?: { get(): Promise<string | null>; change(): void };
  /** Notifies when tabs change in a way that could affect the mail tab. Returns an unsubscribe. */
  onMailTabChange(listener: () => void): () => void;
};
