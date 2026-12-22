import { DEFAULT_IGNORED_SENDERS } from "../services/ignore";
import type { UserProfile } from "../types";

export const SCAN_LIMITS = [25, 50, 100, 250] as const;
export type ScanLimit = (typeof SCAN_LIMITS)[number];

/** Ask searches at least this many emails: an exam announced a month ago is not in the newest 50. */
export const ASK_LIMIT = 150;

export type AiProviderId = "off" | "chrome" | "groq" | "openrouter" | "gemini" | "ollama";

export type AiSettings = {
  provider: AiProviderId;
  /** Model id for cloud/local providers; empty means the provider's default. */
  model: string;
  /** One key per provider, so a key is only ever sent to the service it belongs to. Stored locally, never synced. */
  apiKeys: ApiKeys;
  /** Write the brief without a click when there is new mail. Unset means the provider's default (see `writesByItself`). */
  autoWrite?: boolean;
};

/**
 * On-device AI may start by itself, since nothing leaves the computer. A cloud provider gets email
 * text only after a click, unless the student chose otherwise for that provider.
 */
export function writesByItself(ai: AiSettings) {
  return ai.autoWrite ?? (ai.provider === "chrome" || ai.provider === "ollama");
}

export type ApiKeys = Partial<Record<AiProviderId, string>>;

/** The key of the chosen provider, or an empty string. */
export function apiKeyFor(ai: AiSettings) {
  return ai.apiKeys[ai.provider]?.trim() ?? "";
}

/** What keys look like, for sorting out a key saved before each provider had its own. */
const keyShapes: Array<[RegExp, AiProviderId]> = [
  [/^gsk_/, "groq"],
  [/^sk-or-/, "openrouter"],
  [/^AIza/, "gemini"]
];

/**
 * Older versions kept a single key for every provider. It goes to the provider it was made for,
 * or, when its shape is unknown, to the provider that was in use. A key nobody can place is dropped.
 */
export function placeLegacyKey(key: string, provider: AiProviderId | undefined): ApiKeys {
  const trimmed = key.trim();
  if (!trimmed) {
    return {};
  }
  const owner = keyShapes.find(([shape]) => shape.test(trimmed))?.[1] ?? provider;
  return owner === "groq" || owner === "openrouter" || owner === "gemini" ? { [owner]: trimmed } : {};
}

export type PanelSettings = {
  profile: UserProfile;
  scanLimit: ScanLimit;
  /** Show a notification before a deadline or event. */
  remind: boolean;
  ai: AiSettings;
};

export const defaultSettings: PanelSettings = {
  profile: { courses: [], vipSenders: [], mutedSenders: [], ignoredSenders: DEFAULT_IGNORED_SENDERS, ignoreMusic: true },
  scanLimit: 50,
  remind: false,
  ai: { provider: "chrome", model: "", apiKeys: {} }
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
    remind: stored?.remind === true,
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

/** Adds a sender to the hidden list. */
export function withHiddenSender(profile: UserProfile, sender: { sender: string; senderAddress?: string }): UserProfile {
  const key = senderKey(sender);
  return { ...withSenderPreference(profile, sender, "none"), ignoredSenders: [...profile.ignoredSenders.filter((entry) => entry.trim().toLowerCase() !== key), key] };
}

/** Parses a comma- or newline-separated list typed by the user. */
export function parseList(value: string): string[] {
  return [...new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))];
}
