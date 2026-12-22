import { OwaServiceError } from "../mail/owaProtocol";
import type { SyncProgress } from "../mail/sync";
import type { MailMessage } from "../types";

export type SyncErrorInfo = {
  code: string;
  message: string;
};

export type SyncPhase = "idle" | "syncing" | "ready" | "stopped" | "error";

export type SyncState = {
  phase: SyncPhase;
  messages: MailMessage[];
  /** Where the visible messages came from. */
  origin: "none" | "cache" | "live";
  progress?: SyncProgress;
  lastSyncedAt?: number;
  stats?: { fetched: number; fromCache: number };
  error?: SyncErrorInfo;
};

export type SyncAction =
  | { type: "cacheLoaded"; messages: MailMessage[]; lastSyncedAt?: number }
  | { type: "started" }
  | { type: "progress"; progress: SyncProgress }
  | { type: "succeeded"; messages: MailMessage[]; at: number; stats: { fetched: number; fromCache: number } }
  | { type: "stopped" }
  /** Nothing to do until the student opens GUC mail or signs in. */
  | { type: "waiting" }
  | { type: "failed"; error: SyncErrorInfo }
  | { type: "cleared" };

export const initialSyncState: SyncState = { phase: "idle", messages: [], origin: "none" };

export function syncReducer(state: SyncState, action: SyncAction): SyncState {
  switch (action.type) {
    case "cacheLoaded":
      // Never let a slow cache read replace live results.
      if (state.origin === "live") {
        return state;
      }
      return {
        ...state,
        messages: action.messages,
        origin: action.messages.length > 0 ? "cache" : "none",
        lastSyncedAt: action.lastSyncedAt
      };
    case "started":
      return { ...state, phase: "syncing", progress: { phase: "listing" }, error: undefined };
    case "progress":
      return state.phase === "syncing" ? { ...state, progress: action.progress } : state;
    case "succeeded":
      return {
        phase: "ready",
        messages: action.messages,
        origin: "live",
        lastSyncedAt: action.at,
        stats: action.stats
      };
    case "stopped":
      return { ...state, phase: "stopped", progress: undefined };
    case "waiting":
      return { ...state, phase: "idle", progress: undefined };
    case "failed":
      return { ...state, phase: "error", progress: undefined, error: action.error };
    case "cleared":
      return initialSyncState;
  }
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException ? error.name === "AbortError" : error instanceof Error && error.name === "AbortError";
}

/** Turns any failure into a short message the panel can show. */
export function describeSyncError(error: unknown): SyncErrorInfo {
  if (error instanceof OwaServiceError) {
    const messages: Record<string, string> = {
      NoMailTab: "Open GUC mail in a tab, then scan again.",
      SignedOut: "Sign in to GUC mail, then scan again.",
      SessionExpired: "Your GUC mail session expired. Sign in, then scan again.",
      TabUnavailable: "Couldn't reach the GUC mail tab. Reload it, then scan again.",
      UnexpectedShape: "GUC mail answered in an unexpected format. SmartMail may need an update."
    };
    return { code: error.code, message: messages[error.code] ?? error.message };
  }
  return { code: "Unknown", message: error instanceof Error ? error.message : "Something went wrong while reading mail." };
}

export function describeProgress(progress: SyncProgress | undefined) {
  if (!progress || progress.phase === "listing") {
    return "Listing your newest emails...";
  }
  if (progress.phase === "bodies") {
    return `Reading new emails ${progress.done}/${progress.total}...`;
  }
  return "Finishing up...";
}
