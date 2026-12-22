import { AiError, type AiAvailability, type AiProvider, type GenerateRequest } from "./provider";

/** The parts of Chrome's Prompt API (Chrome 138+ in extensions) SmartMail uses. */
type ChromeAvailability = "unavailable" | "downloadable" | "downloading" | "available";

type LanguageOptions = {
  expectedInputs?: Array<{ type: "text"; languages?: string[] }>;
  expectedOutputs?: Array<{ type: "text"; languages?: string[] }>;
};

type LanguageModelSession = {
  prompt(input: string, options?: { responseConstraint?: Record<string, unknown>; signal?: AbortSignal }): Promise<string>;
  clone(options?: { signal?: AbortSignal }): Promise<LanguageModelSession>;
  destroy(): void;
};

export type LanguageModelApi = {
  availability(options?: LanguageOptions): Promise<ChromeAvailability>;
  create(
    options?: LanguageOptions & {
      initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
      signal?: AbortSignal;
      monitor?: (monitor: EventTarget) => void;
    }
  ): Promise<LanguageModelSession>;
};

const languages: LanguageOptions = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }]
};

export function getLanguageModelApi(): LanguageModelApi | undefined {
  return (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
}

/** Gemini Nano, running inside Chrome. Nothing leaves the computer. */
export function createChromeAiProvider(api: LanguageModelApi | undefined = getLanguageModelApi()): AiProvider {
  // One base session per system prompt; every request runs on a clone so context never piles up.
  const baseSessions = new Map<string, Promise<LanguageModelSession>>();

  const baseSession = (system: string, request: GenerateRequest) => {
    let session = baseSessions.get(system);
    if (!session) {
      session = api!.create({
        ...languages,
        initialPrompts: [{ role: "system", content: system }],
        monitor(monitor) {
          monitor.addEventListener("downloadprogress", (event) => request.onDownloadProgress?.((event as ProgressEvent).loaded));
        }
      });
      session.catch(() => baseSessions.delete(system));
      baseSessions.set(system, session);
    }
    return session;
  };

  return {
    id: "chrome",
    label: "Gemini Nano on this device",
    batchChars: 5000,
    perEmailChars: 1500,
    noArabic: true,

    async availability(): Promise<AiAvailability> {
      if (!api) {
        return { status: "unavailable", reason: "This browser has no built-in AI. It needs Chrome 138 or newer on a supported computer." };
      }
      try {
        const status = await api.availability(languages);
        if (status === "available") {
          return { status: "ready" };
        }
        if (status === "downloadable" || status === "downloading") {
          return { status };
        }
        return { status: "unavailable", reason: "This computer doesn't meet the requirements for Chrome's on-device AI." };
      } catch {
        return { status: "unavailable", reason: "Chrome's on-device AI couldn't be started." };
      }
    },

    async generate(request) {
      if (!api) {
        throw new AiError("This browser has no built-in AI.", "Unavailable");
      }
      const openSession = async () => (await baseSession(request.system, request)).clone({ signal: request.signal });
      let session: LanguageModelSession;
      try {
        session = await openSession().catch((error: unknown) => {
          if (request.signal?.aborted) {
            throw error;
          }
          // Chrome can drop an idle session. Start a fresh one before giving up.
          baseSessions.delete(request.system);
          return openSession();
        });
      } catch (error) {
        if (request.signal?.aborted) {
          throw error;
        }
        throw new AiError("Chrome's on-device AI couldn't be started. It may still be downloading.", "Unavailable");
      }
      try {
        return await session.prompt(request.prompt, { responseConstraint: request.schema, signal: request.signal });
      } catch (error) {
        if (request.signal?.aborted) {
          throw error;
        }
        const name = error instanceof Error ? error.name : "";
        if (name === "QuotaExceededError") {
          throw new AiError("The email batch was too long for the on-device model.", "BadOutput");
        }
        // One bad answer (or an email in a language the model doesn't know) must not end the whole brief.
        throw new AiError(
          name === "NotSupportedError" ? "The on-device model doesn't support the language of these emails." : "The on-device model couldn't answer. Try again.",
          "Failed"
        );
      } finally {
        session.destroy();
      }
    }
  };
}
