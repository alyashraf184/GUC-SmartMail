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
  profile: { courses: [], vipSenders: [], mutedSenders: [] },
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

/** Parses a comma- or newline-separated list typed by the user. */
export function parseList(value: string): string[] {
  return [...new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))];
}
