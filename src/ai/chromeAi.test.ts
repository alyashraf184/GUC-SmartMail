import { describe, expect, it, vi } from "vitest";
import { createChromeAiProvider, type LanguageModelApi } from "./chromeAi";

function fakeApi(status: "unavailable" | "downloadable" | "downloading" | "available" = "available") {
  const prompts: string[] = [];
  const destroyed = vi.fn();
  const session = {
    prompt: vi.fn(async (input: string) => {
      prompts.push(input);
      return `reply to ${input}`;
    }),
    clone: vi.fn(async () => session),
    destroy: destroyed
  };
  const api: LanguageModelApi = {
    availability: vi.fn(async () => status),
    create: vi.fn(async (options) => {
      const monitor = new EventTarget();
      options?.monitor?.(monitor);
      const progress = new Event("downloadprogress") as Event & { loaded: number };
      progress.loaded = 0.5;
      monitor.dispatchEvent(progress);
      return session;
    })
  };
  return { api, session, prompts, destroyed };
}

describe("createChromeAiProvider", () => {
  it("maps Chrome's availability states", async () => {
    expect(await createChromeAiProvider(undefined).availability()).toMatchObject({ status: "unavailable" });
    expect(await createChromeAiProvider(fakeApi("available").api).availability()).toEqual({ status: "ready" });
    expect(await createChromeAiProvider(fakeApi("downloadable").api).availability()).toEqual({ status: "downloadable" });
    expect(await createChromeAiProvider(fakeApi("unavailable").api).availability()).toMatchObject({ status: "unavailable" });
  });

  it("reuses one base session per system prompt and destroys each clone", async () => {
    const { api, session, destroyed } = fakeApi();
    const provider = createChromeAiProvider(api);
    const progress = vi.fn();

    await expect(provider.generate({ system: "sys", prompt: "a", schema: { type: "object" }, onDownloadProgress: progress })).resolves.toBe("reply to a");
    await provider.generate({ system: "sys", prompt: "b" });

    expect(api.create).toHaveBeenCalledTimes(1);
    expect(session.clone).toHaveBeenCalledTimes(2);
    expect(destroyed).toHaveBeenCalledTimes(2);
    expect(session.prompt).toHaveBeenCalledWith("a", { responseConstraint: { type: "object" }, signal: undefined });
    expect(progress).toHaveBeenCalledWith(0.5);
  });

  it("starts a fresh session when Chrome dropped the old one", async () => {
    const { api, session } = fakeApi();
    const provider = createChromeAiProvider(api);
    await provider.generate({ system: "s", prompt: "a" });
    session.clone.mockRejectedValueOnce(Object.assign(new Error("gone"), { name: "InvalidStateError" }));
    await expect(provider.generate({ system: "s", prompt: "b" })).resolves.toBe("reply to b");
    expect(api.create).toHaveBeenCalledTimes(2);
  });

  it("treats one failed answer as a hiccup, not as missing AI", async () => {
    const { api, session } = fakeApi();
    session.prompt.mockRejectedValueOnce(Object.assign(new Error("other"), { name: "UnknownError" }));
    await expect(createChromeAiProvider(api).generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "Failed" });
    session.prompt.mockRejectedValueOnce(Object.assign(new Error("language"), { name: "NotSupportedError" }));
    await expect(createChromeAiProvider(api).generate({ system: "s", prompt: "p" })).rejects.toThrow("doesn't support the language");
  });

  it("explains an oversized prompt", async () => {
    const { api, session } = fakeApi();
    session.prompt.mockRejectedValueOnce(Object.assign(new Error("too big"), { name: "QuotaExceededError" }));
    await expect(createChromeAiProvider(api).generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "BadOutput" });
  });
});
