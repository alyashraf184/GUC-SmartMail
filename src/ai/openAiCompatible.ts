import { z } from "zod";
import { abortableDelay, AiError, cloudProviders, type AiAvailability, type AiProvider, type CloudProviderId, type GenerateRequest } from "./provider";

export type OpenAiCompatibleOptions = {
  provider: CloudProviderId;
  apiKey: string;
  model: string;
  /** Whether the extension may call the provider's origin. */
  hasPermission: () => Promise<boolean>;
  fetchImpl?: typeof fetch;
  /** Retries after a 429, or after a busy 5xx, before giving up. */
  maxRetries?: number;
  /** Longest a single request may take before it fails with a timeout. */
  timeoutMs?: number;
};

const chatResponse = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullish() })
      })
    )
    .min(1)
});

const modelList = z.object({ data: z.array(z.object({ id: z.string() })) });

/** Groq, OpenRouter, Gemini and Ollama all speak the OpenAI chat completions protocol. */
export function createOpenAiCompatibleProvider({
  provider,
  apiKey,
  model,
  hasPermission,
  fetchImpl,
  maxRetries = 2,
  timeoutMs = 90_000
}: OpenAiCompatibleOptions): AiProvider & {
  listModels(signal?: AbortSignal): Promise<string[]>;
} {
  const info = cloudProviders[provider];
  const pickedModel = info.retiredModels?.includes(model.trim()) ? "" : model.trim();
  const resolvedModel = pickedModel || info.defaultModel;
  const doFetch = fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));

  const headers = () => {
    const result: Record<string, string> = {
      "Content-Type": "application/json"
    };
    if (apiKey.trim()) {
      result.Authorization = `Bearer ${apiKey.trim()}`;
    }
    if (provider === "openrouter") {
      result["X-Title"] = "GUC SmartMail";
    }
    return result;
  };

  async function request(path: string, init: RequestInit, signal?: AbortSignal) {
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      return await doFetch(`${info.baseUrl}${path}`, {
        ...init,
        headers: headers(),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      if (timeout.aborted) {
        throw new AiError(
          `${info.label} took more than ${Math.round(timeoutMs / 1000)} seconds to answer. Try again, or pick a faster model in Settings.`,
          "Timeout"
        );
      }
      throw new AiError(provider === "ollama" ? "Couldn't reach Ollama. Is it running?" : `Couldn't reach ${info.label}. Check your connection.`, "Network");
    }
  }

  async function failure(response: Response, modelId = resolvedModel): Promise<AiError> {
    const detail = await response.text().catch(() => "");
    const message = extractErrorMessage(detail);
    switch (response.status) {
      case 401:
      case 403:
        return new AiError(
          provider === "ollama" ? "Ollama refused the request. Start it with OLLAMA_ORIGINS=chrome-extension://*" : `${info.label} rejected the API key.`,
          "BadKey"
        );
      case 404:
        return new AiError(`${info.label} doesn't know the model "${modelId}". Pick another in Settings.`, "ModelNotFound");
      case 429:
        return new AiError(`${info.label} rate limit reached. Try again in a minute${message ? `: ${message}` : "."}`, "RateLimited");
      case 500:
      case 502:
      case 503:
      case 504:
        return new AiError(`${info.label} is busy right now (${response.status}). Its servers are overloaded; try again in a minute.`, "Busy");
      default:
        return new AiError(`${info.label} answered ${response.status}${message ? `: ${message}` : ""}`, "Http");
    }
  }

  return {
    id: provider,
    label: `${info.label} · ${resolvedModel}`,
    batchChars: info.batchChars ?? (provider === "ollama" ? 8000 : 12000),
    perEmailChars: 2500,

    async availability(): Promise<AiAvailability> {
      if (info.needsKey && !apiKey.trim()) {
        return { status: "needsKey" };
      }
      return (await hasPermission()) ? { status: "ready" } : { status: "needsPermission" };
    },

    async generate(request: GenerateRequest) {
      // With no model chosen, a busy or rate-limited default hands over to the provider's fallbacks.
      const models = pickedModel ? [resolvedModel] : [resolvedModel, ...(info.fallbackModels ?? [])];
      let firstError: unknown;
      for (const [index, candidate] of models.entries()) {
        try {
          // A model with a fallback after it retries once; the last one gets the full retries.
          const hasFallback = index < models.length - 1;
          return await generateWith(candidate, request, hasFallback ? Math.min(1, maxRetries) : maxRetries, hasFallback);
        } catch (error) {
          if (request.signal?.aborted || !(error instanceof AiError) || !SWITCHABLE.has(error.code)) {
            throw error;
          }
          firstError ??= error;
        }
      }
      throw firstError;
    },

    async listModels(signal?: AbortSignal) {
      const response = await request("/models", { method: "GET" }, signal);
      if (!response.ok) {
        throw await failure(response);
      }
      const parsed = modelList.safeParse(await response.json().catch(() => null));
      if (!parsed.success) {
        throw new AiError(`${info.label} sent an unexpected model list.`, "BadOutput");
      }
      return parsed.data.data.map((entry) => entry.id.replace(/^models\//, "")).sort();
    }
  };

  async function generateWith(modelId: string, { system, prompt, schema, signal, onWait }: GenerateRequest, retries: number, hasFallback: boolean) {
    const body = JSON.stringify({
      model: modelId,
      temperature: 0.2,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt }
      ],
      ...(schema ? { response_format: { type: "json_object" } } : {}),
      // GPT-OSS thinks before it answers. A little is plenty for summaries, and thinking counts against the free limit.
      ...(provider === "groq" && /gpt-oss/i.test(modelId) ? { reasoning_effort: "low", include_reasoning: false } : {})
    });

    for (let attempt = 0; ; attempt += 1) {
      const response = await request("/chat/completions", { method: "POST", body }, signal);
      if (response.status === 429 && attempt < retries) {
        const wait = rateLimitWaitMs(response.headers.get("retry-after"));
        // Another model has its own limit, so switching beats a long wait. More than a minute means a daily limit.
        if (wait <= (hasFallback ? SHORT_WAIT_MS : LONGEST_WAIT_MS)) {
          onWait?.(Math.ceil(wait / 1000));
          await abortableDelay(wait, signal);
          continue;
        }
      }
      // 500, 502, 503 and 504 mean the provider is overloaded for a moment (common on free tiers): wait 4s, then 8s.
      if (isBusy(response.status) && attempt < retries) {
        await abortableDelay(retryDelayMs(response.headers.get("retry-after"), 4 * 2 ** attempt), signal);
        continue;
      }
      if (!response.ok) {
        throw await failure(response, modelId);
      }
      const parsed = chatResponse.safeParse(await response.json().catch(() => null));
      const content = parsed.success ? parsed.data.choices[0]?.message.content : undefined;
      if (!content) {
        throw new AiError(`${info.label} sent an empty reply.`, "BadOutput");
      }
      return content;
    }
  }
}

/** Errors worth handing to the next model instead of failing. */
const SWITCHABLE: ReadonlySet<string> = new Set(["Busy", "RateLimited", "Timeout", "ModelNotFound", "Http"]);

const SHORT_WAIT_MS = 10_000;
/** Free tiers count words per minute, so waiting out a full minute is normal and worth it. */
const LONGEST_WAIT_MS = 65_000;

/** How long a rate-limited provider asks us to wait; 4 seconds when it doesn't say. */
export function rateLimitWaitMs(retryAfter: string | null) {
  const seconds = Number(retryAfter);
  return Math.max(1, Number.isFinite(seconds) && seconds > 0 ? seconds : 4) * 1000;
}

/** Seconds from a busy server's Retry-After, clamped to 1..20s so a brief never hangs for long. */
export function retryDelayMs(retryAfter: string | null, fallbackSeconds = 4) {
  const seconds = Number(retryAfter);
  return Math.min(Math.max(Number.isFinite(seconds) && seconds > 0 ? seconds : fallbackSeconds, 1), 20) * 1000;
}

function isBusy(status: number) {
  return status === 500 || status === 502 || status === 503 || status === 504;
}

function extractErrorMessage(body: string) {
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown } | Array<{ error?: { message?: unknown } }>;
    };
    const error = Array.isArray(parsed.error) ? parsed.error[0]?.error : parsed.error;
    return typeof error?.message === "string" ? error.message.slice(0, 160) : "";
  } catch {
    return body.slice(0, 160).trim();
  }
}
