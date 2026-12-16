import { DEFAULT_IGNORED_SENDERS } from "../services/ignore";
import type { UserProfile } from "../types";

export const SCAN_LIMITS = [25, 50, 100, 250] as const;
export type ScanLimit = (typeof SCAN_LIMITS)[number];

export type AiProviderId = "off" | "chrome" | "groq" | "openrouter" | "gemini" | "ollama";

export type AiSettings = {
  provider: AiProviderId;
  /** Model id for cloud/local providers; empty means the provider's default. */
  model: string;
  /** Stored in local (never synced) extension storage. */
  apiKey: string;
};

export type PanelSettings = {
  profile: UserProfile;
  scanLimit: ScanLimit;
  ai: AiSettings;
};

export const defaultSettings: PanelSettings = {
  profile: { courses: [], vipSenders: [], mutedSenders: [], ignoredSenders: DEFAULT_IGNORED_SENDERS, ignoreMusic: true },
  scanLimit: 50,
  ai: { provider: "chrome", model: "", apiKey: "" }
};

export interface SettingsStore {
  load(): Promise<PanelSettings>;
  save(settings: PanelSettings): Promise<void>;
}

/** Fills in anything missing from stored settings (older versions, partial saves). */
export function withDefaults(stored: Partial<PanelSettings> | null | undefined): PanelSettings {
  const scanLimit = SCAN_LIMITS.includes(stored?.scanLimit as ScanLimit) ? (stored!.scanLimit as ScanLimit) : defaultSettings.scanLimit;
  return {
    profile: { ...defaultSettings.profile, ...stored?.profile },
    scanLimit,
    ai: { ...defaultSettings.ai, ...stored?.ai }
  };
}

export type SenderPreference = "vip" | "muted" | "none";

/** The entry stored for a sender: the address when known, else the display name. */
export function senderKey(sender: { sender: string; senderAddress?: string }) {
  return (sender.senderAddress || sender.sender).trim().toLowerCase();
}

export type SenderMatch = {
  preference: SenderPreference;
  /** The Settings entry that matched, when it is broader than this exact sender ("newsletter@"). */
  viaRule?: string;
};

/** Mirrors the analyzer: an entry matches when it appears in the sender's name or address; VIP wins. */
export function senderPreference(profile: UserProfile, sender: { sender: string; senderAddress?: string }): SenderMatch {
  const key = senderKey(sender);
  const senderText = `${sender.sender} ${sender.senderAddress ?? ""}`.toLowerCase();
  for (const [preference, list] of [["vip", profile.vipSenders], ["muted", profile.mutedSenders]] as const) {
    const entries = list.map((entry) => entry.trim().toLowerCase()).filter(Boolean);
    if (entries.includes(key)) {
      return { preference };
    }
    const rule = entries.find((entry) => senderText.includes(entry));
    if (rule) {
      return { preference, viaRule: rule };
    }
  }
  return { preference: "none" };
}

/** Moves a sender into the VIP list, the muted list, or neither. */
export function withSenderPreference(profile: UserProfile, sender: { sender: string; senderAddress?: string }, preference: SenderPreference): UserProfile {
  const key = senderKey(sender);
  const without = (list: string[]) => list.filter((entry) => entry.trim().toLowerCase() !== key);
  return {
    ...profile,
    vipSenders: preference === "vip" ? [...without(profile.vipSenders), key] : without(profile.vipSenders),
    mutedSenders: preference === "muted" ? [...without(profile.mutedSenders), key] : without(profile.mutedSenders)
  };
}

/** Parses a comma- or newline-separated list typed by the user. */
export function parseList(value: string): string[] {
  return [...new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))];
}
