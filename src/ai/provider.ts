import type { AiProviderId } from "../ui/settings";

export type AiErrorCode =
  | "Unavailable"
  | "NeedsKey"
  | "NeedsPermission"
  | "BadKey"
  | "RateLimited"
  | "ModelNotFound"
  | "Network"
  | "Timeout"
  | "Busy"
  | "BadOutput"
  | "Http";

export class AiError extends Error {
  constructor(
    message: string,
    readonly code: AiErrorCode
  ) {
    super(message);
    this.name = "AiError";
  }
}

export type AiAvailability =
  | { status: "ready" }
  /** Chrome's on-device model is supported but not downloaded yet. */
  | { status: "downloadable" }
  | { status: "downloading" }
  | { status: "needsKey" }
  | { status: "needsPermission" }
  | { status: "unavailable"; reason: string };

export type GenerateRequest = {
  system: string;
  prompt: string;
  /** JSON schema the reply must follow. Providers that can't enforce it still get asked for JSON. */
  schema?: Record<string, unknown>;
  signal?: AbortSignal;
  /** 0..1 while Chrome downloads its on-device model. */
  onDownloadProgress?: (fraction: number) => void;
};

export interface AiProvider {
  readonly id: AiProviderId;
  /** Shown to the user: "Gemini Nano on this device", "Groq · llama-3.1-8b-instant". */
  readonly label: string;
  /** Characters of email text to send per request; small for on-device models. */
  readonly batchChars: number;
  /** Characters kept from each email body. */
  readonly perEmailChars: number;
  availability(): Promise<AiAvailability>;
  generate(request: GenerateRequest): Promise<string>;
  /** Model ids the provider offers, for providers that can list them. */
  listModels?(signal?: AbortSignal): Promise<string[]>;
}

export type CloudProviderId = Exclude<AiProviderId, "off" | "chrome">;

export type CloudProviderInfo = {
  label: string;
  baseUrl: string;
  defaultModel: string;
  /** Host permission requested when the user picks this provider. */
  origin: string;
  needsKey: boolean;
  keyUrl?: string;
  /** Shown next to the provider in Settings. */
  note: string;
  /** Tried in order when the default model is busy, rate limited or gone. Only used when no model is set. */
  fallbackModels?: string[];
  /** Characters of email text per request; bigger means fewer requests against free-tier limits. */
  batchChars?: number;
};

export const cloudProviders: Record<CloudProviderId, CloudProviderInfo> = {
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.1-8b-instant",
    origin: "https://api.groq.com/*",
    needsKey: true,
    keyUrl: "https://console.groq.com/keys",
    note: "Fast, free tier with daily limits. Email text is sent to Groq."
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openrouter/free",
    origin: "https://openrouter.ai/*",
    needsKey: true,
    keyUrl: "https://openrouter.ai/settings/keys",
    note: "Free models with daily limits. Some free model hosts log prompts; email text is sent to them."
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    // Flash-Lite thinks at the minimum level by default, so a batch takes seconds instead of minutes.
    defaultModel: "gemini-flash-lite-latest",
    // Each model has its own free-tier quota, so a busy or used-up Flash-Lite can hand over to Flash.
    fallbackModels: ["gemini-flash-latest", "gemini-2.5-flash-lite"],
    batchChars: 36000,
    origin: "https://generativelanguage.googleapis.com/*",
    needsKey: true,
    keyUrl: "https://aistudio.google.com/apikey",
    note: "On the free tier, Google may use prompts and responses to improve its products. Avoid it for private mail."
  },
  ollama: {
    label: "Ollama on this computer",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.2",
    origin: "http://localhost:11434/*",
    needsKey: false,
    note: "Runs locally; nothing leaves your computer. If it answers 403, start Ollama with OLLAMA_ORIGINS=chrome-extension://*"
  }
};

export function isCloudProvider(id: AiProviderId): id is CloudProviderId {
  return id in cloudProviders;
}

/** Waits `ms`, or rejects as soon as the signal aborts. */
export function abortableDelay(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}
