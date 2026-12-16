import { describe, expect, it, vi } from "vitest";
import { createOpenAiCompatibleProvider, retryDelayMs } from "./openAiCompatible";
import { AiError } from "./provider";

const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

function setup(responses: Response[], overrides: Partial<Parameters<typeof createOpenAiCompatibleProvider>[0]> = {}) {
  const fetchImpl = vi.fn(async () => responses.shift() ?? new Response("", { status: 500 }));
  const provider = createOpenAiCompatibleProvider({
    provider: "groq",
    apiKey: " test-key ",
    model: "",
    hasPermission: async () => true,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    ...overrides
  });
  return { provider, fetchImpl };
}

describe("createOpenAiCompatibleProvider", () => {
  it("posts a chat completion with the default model and asks for JSON", async () => {
    const { provider, fetchImpl } = setup([reply('{"ok":true}')]);
    await expect(provider.generate({ system: "sys", prompt: "hi", schema: { type: "object" } })).resolves.toBe('{"ok":true}');

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: "llama-3.1-8b-instant",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "hi" }
      ]
    });
    expect(provider.label).toBe("Groq · llama-3.1-8b-instant");
  });

  it("retries once after a rate limit", async () => {
    vi.useFakeTimers();
    try {
      const { provider, fetchImpl } = setup([new Response("", { status: 429, headers: { "retry-after": "1" } }), reply("done")]);
      const result = provider.generate({ system: "s", prompt: "p" });
      await vi.advanceTimersByTimeAsync(1000);
      await expect(result).resolves.toBe("done");
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("maps HTTP failures to plain errors", async () => {
    const { provider } = setup([new Response(JSON.stringify({ error: { message: "Invalid API Key" } }), { status: 401 })]);
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "BadKey" });

    const { provider: missingModel } = setup([new Response("{}", { status: 404 })], { model: "nope" });
    await expect(missingModel.generate({ system: "s", prompt: "p" })).rejects.toThrow('doesn\'t know the model "nope"');
  });

  it("reports network failures and empty replies", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const { provider } = setup([], { provider: "ollama", apiKey: "", fetchImpl: failing as unknown as typeof fetch });
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toThrow("Is it running?");

    const { provider: empty } = setup([reply("")]);
    await expect(empty.generate({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(AiError);
  });

  it("needs a key and a host permission before it is ready", async () => {
    expect(await setup([], { apiKey: "" }).provider.availability()).toEqual({ status: "needsKey" });
    expect(await setup([], { hasPermission: async () => false }).provider.availability()).toEqual({ status: "needsPermission" });
    expect(await setup([], { provider: "ollama", apiKey: "" }).provider.availability()).toEqual({ status: "ready" });
  });

  it("lists models without Gemini's models/ prefix", async () => {
    const { provider } = setup([new Response(JSON.stringify({ data: [{ id: "models/gemini-b" }, { id: "models/gemini-a" }] }), { status: 200 })], { provider: "gemini" });
    await expect(provider.listModels()).resolves.toEqual(["gemini-a", "gemini-b"]);
  });
});

describe("request timeout", () => {
  it("fails with a timeout instead of waiting forever", async () => {
    const hang = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    }));
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true, fetchImpl: hang, timeoutMs: 20 });
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "Timeout" });
  });

  it("defaults Gemini to the faster Flash-Lite model", () => {
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true });
    expect(provider.label).toBe("Google Gemini · gemini-flash-lite-latest");
  });
});

describe("busy provider", () => {
  it("retries a 503 and succeeds when the provider recovers", async () => {
    vi.useFakeTimers();
    const ok = new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }] }), { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(ok);
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true, fetchImpl });
    const reply = provider.generate({ system: "s", prompt: "p" });
    await vi.advanceTimersByTimeAsync(5000);
    await expect(reply).resolves.toBe("hi");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("says the provider is busy when it stays overloaded", async () => {
    const fetchImpl = vi.fn(async () => new Response("busy", { status: 503 }));
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true, fetchImpl, maxRetries: 0 });
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "Busy", message: expect.stringContaining("busy right now (503)") });
  });
});

describe("model fallback", () => {
  const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  const modelOf = (init?: RequestInit) => (JSON.parse(String(init?.body)) as { model: string }).model;

  it("hands a busy default model over to the next one", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
      modelOf(init) === "gemini-flash-lite-latest" ? new Response("busy", { status: 503 }) : ok("from fallback")
    );
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true, fetchImpl, maxRetries: 0 });
    await expect(provider.generate({ system: "s", prompt: "p" })).resolves.toBe("from fallback");
    expect(fetchImpl.mock.calls.map(([, init]) => modelOf(init))).toEqual(["gemini-flash-lite-latest", "gemini-flash-latest"]);
  });

  it("keeps a model the user picked and never switches it", async () => {
    const fetchImpl = vi.fn(async () => new Response("busy", { status: 503 }));
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "my-model", hasPermission: async () => true, fetchImpl, maxRetries: 0 });
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "Busy" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("does not switch models over a bad key", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 401 }));
    const provider = createOpenAiCompatibleProvider({ provider: "gemini", apiKey: "k", model: "", hasPermission: async () => true, fetchImpl, maxRetries: 0 });
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "BadKey" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("retryDelayMs", () => {
  it("clamps Retry-After", () => {
    expect(retryDelayMs(null)).toBe(4000);
    expect(retryDelayMs("0.2")).toBe(1000);
    expect(retryDelayMs("600")).toBe(20000);
  });
});
