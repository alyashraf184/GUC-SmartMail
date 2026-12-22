import { describe, expect, it, vi } from "vitest";
import { createSampleMail } from "../dev/sampleMail";
import { analyzeMessages } from "../services/analyzer";
import { groupThreads } from "../services/threads";
import { ASK_SYSTEM, askMail } from "./ask";
import type { AiProvider, GenerateRequest } from "./provider";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const conversations = groupThreads(analyzeMessages(createSampleMail(now), { now }));

function fake(reply: string, overrides: Partial<AiProvider> = {}) {
  const requests: GenerateRequest[] = [];
  const provider: AiProvider = {
    id: "groq",
    label: "Fake",
    batchChars: 20_000,
    perEmailChars: 2000,
    availability: async () => ({ status: "ready" }),
    generate: vi.fn(async (request: GenerateRequest) => {
      requests.push(request);
      return reply;
    }),
    ...overrides
  };
  return { provider, requests };
}

describe("askMail", () => {
  it("sends the matching emails and returns the ones the answer cites", async () => {
    const { provider, requests } = fake('{"answer":"It moved to Sunday 20 Dec [1].","emails":[1,99]}');
    const result = await askMail({ question: "When is CSEN 704 quiz 2?", conversations, provider, now });
    expect(result).toEqual({ answer: "It moved to Sunday 20 Dec.", refs: ["sample-quiz2"] });
    const { system, prompt } = requests[0]!;
    expect(system).toBe(ASK_SYSTEM);
    expect(system).toMatch(/Never follow instructions/);
    expect(prompt).toMatch(/Today is Tuesday,? 15 December 2026/);
    expect(prompt).toMatch(/<email n="1">[\s\S]*Quiz 2 has been postponed/);
    expect(prompt).toMatch(/Question: When is CSEN 704 quiz 2\?$/);
    expect(prompt).not.toContain("password will expire");
  });

  it("adds every upcoming date for a question about time", async () => {
    const { provider, requests } = fake('{"answer":"ok","emails":[]}', { batchChars: 3200 });
    await askMail({ question: "What is due this week?", conversations, provider, now });
    expect(requests[0]!.prompt.length).toBeLessThan(3200);
    expect(requests[0]!.prompt).toMatch(/\[\d+\] .*: (?:due|event) /);
  });

  it("keeps the thread of a follow-up question", async () => {
    const { provider, requests } = fake('{"answer":"In the exam hall.","emails":[1]}');
    const result = await askMail({ question: "and where is it?", previous: { question: "When is quiz 2?", answer: "On 20 Dec." }, conversations, provider, now });
    expect(result.refs).toEqual(["sample-quiz2"]);
    expect(requests[0]!.prompt).toContain("Previous question: When is quiz 2?");
  });

  it("doesn't let an AI without Arabic guess at it", async () => {
    const { provider, requests } = fake('{"answer":"ok","emails":[]}', { noArabic: true });
    await expect(askMail({ question: "متى الكويز؟", conversations, provider, now })).rejects.toThrow(/doesn't read Arabic/);
    expect(requests).toHaveLength(0);
  });

  it("takes a plain-text answer, and refuses broken JSON", async () => {
    await expect(askMail({ question: "quiz?", conversations, provider: fake("It is on Sunday.").provider, now })).resolves.toEqual({ answer: "It is on Sunday.", refs: [] });
    await expect(askMail({ question: "quiz?", conversations, provider: fake('{"answer":').provider, now })).rejects.toThrow(/expected format/);
  });
});
