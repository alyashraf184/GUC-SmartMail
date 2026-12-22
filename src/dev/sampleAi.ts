import { ASK_SYSTEM } from "../ai/ask";
import { DIGEST_SYSTEM } from "../ai/brief";
import { REPLY_SYSTEM } from "../ai/reply";
import { abortableDelay, cloudProviders, isCloudProvider, type AiProvider } from "../ai/provider";
import { apiKeyFor, type AiSettings } from "../ui/settings";

/**
 * A stand-in AI for the dev preview: answers in the same JSON shapes as a real model,
 * built from the email text with simple rules, so the Brief UI can be tried without a key.
 */
export function createSampleAiProvider(settings: AiSettings, delayMs = 500): AiProvider {
  return {
    id: settings.provider,
    label: "Sample AI (preview)",
    batchChars: 6000,
    perEmailChars: 1500,

    async availability() {
      if (isCloudProvider(settings.provider) && cloudProviders[settings.provider].needsKey && !apiKeyFor(settings)) {
        return { status: "needsKey" };
      }
      return { status: "ready" };
    },

    async generate({ system, prompt, signal }) {
      await abortableDelay(delayMs, signal);
      if (system === DIGEST_SYSTEM) {
        const emails = [...prompt.matchAll(/<email n="(\d+)">[\s\S]*?Subject: (.*)\nBody:\n([\s\S]*?)\n<\/email>/g)].map((match) => {
          const body = (match[3] ?? "").replace(/^(?:dear|hello|hi|hey)\b[^,\n]*,?\s*/i, "");
          const sentences = body.split(/(?<=[.!?])\s+/).map((sentence) => sentence.replace(/\s+/g, " ").trim());
          const actions = sentences.filter((sentence) => /\b(submit|upload|reply|apply|register|sign)\b/i.test(sentence)).map((sentence) => sentence.replace(/\.$/, "")).slice(0, 2);
          const subject = match[2] ?? "";
          return {
            n: Number(match[1]),
            summary: sentences[0] || subject,
            actions,
            importance: /\b(?:newsletter|unsubscribe|fair|club)\b/i.test(body + subject) ? "low" : actions.length > 0 || /quiz|exam|deadline/i.test(body) ? "high" : "medium"
          };
        });
        return JSON.stringify({ emails });
      }

      if (system === REPLY_SYSTEM) {
        const sender = prompt.match(/^From: ([^<\n]*)/m)?.[1]?.trim() ?? "";
        const wish = prompt.match(/What the student wants to say: (.*)$/m)?.[1];
        return `Dear ${sender},\n\nThank you for your email. ${wish ?? "[your answer]"}\n\nBest regards,\n[your name]`;
      }

      if (system === ASK_SYSTEM) {
        const [, body = ""] = prompt.match(/<email n="1">[\s\S]*?Body:\n([\s\S]*?)\n<\/email>/) ?? [];
        const sentences = body.split(/(?<=[.!?])\s+/).map((sentence) => sentence.replace(/^(?:dear|hello)[^,]*,\s*/i, "").replace(/\s+/g, " ").trim());
        return JSON.stringify({ answer: sentences.find((sentence) => /\d/.test(sentence)) ?? sentences[0] ?? "I didn't find it.", emails: [1] });
      }

      const lines = [...prompt.matchAll(/^\[(\d+)\] [^—]*— (.*?)(?: Actions: (.*?)\.)?(?: Dates: (.*?)\.)? Importance: (\w+)\.$/gm)];
      const bullets = lines
        .filter((line) => line[5] !== "low")
        .slice(0, 4)
        .map((line) => ({ text: `${line[3] ?? line[2]}${line[4] ? ` (${line[4]})` : ""}`, emails: [Number(line[1])] }));
      return JSON.stringify({ bullets });
    }
  };
}
