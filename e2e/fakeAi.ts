import type { HTTPRequest } from "puppeteer-core";

export const OLLAMA_URL = "http://localhost:11434";

type Kind = "digest" | "overview" | "ask" | "reply" | "test";

const kinds: Array<[RegExp, Kind]> = [
  [/^You summarize/, "digest"],
  [/^You write a short/, "overview"],
  [/^You answer/, "ask"],
  [/^You draft/, "reply"]
];

/** Plays the part of Ollama, the AI program that runs on the student's own computer. */
export class FakeAi {
  /** Everything the AI was asked. */
  asked: Array<{ kind: Kind; prompt: string }> = [];

  count(kind: Kind) {
    return this.asked.filter((request) => request.kind === kind).length;
  }

  answer(request: HTTPRequest) {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (request.method() === "OPTIONS") {
      return { status: 204, headers };
    }
    const [system, user] = (JSON.parse(request.postData() ?? "{}").messages ?? []).map((message: { content: string }) => message.content) as [string, string];
    const kind = kinds.find(([pattern]) => pattern.test(system))?.[1] ?? "test";
    this.asked.push({ kind, prompt: user });
    const emails = user.match(/<email n=/g)?.length ?? 0;
    const content = {
      digest: () => JSON.stringify({ emails: Array.from({ length: emails }, (_, index) => ({ n: index + 1, summary: `Fake summary ${index + 1}`, actions: [], importance: "medium" })) }),
      // An AI can be talked into writing code by a nasty email. It must stay text.
      overview: () => JSON.stringify({ bullets: [{ text: "Fake overview <img src=x onerror=alert(1)>", emails: [1] }] }),
      ask: () => JSON.stringify({ answer: "Fake answer from the first email.", emails: [1] }),
      reply: () => "Dear Doctor,\n\nFake draft.",
      test: () => "OK"
    }[kind]();
    return { status: 200, headers, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }) };
  }
}
