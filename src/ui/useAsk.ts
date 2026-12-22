import { useCallback, useEffect, useRef, useState } from "react";
import { askMail, findEmails, type Exchange } from "../ai/ask";
import type { Conversation } from "../services/threads";
import { isAbortError } from "./syncState";
import { changesAvailability, describeAiError, NO_PERMISSION, type AiState } from "./useAi";

export type AskEntry = {
  id: number;
  question: string;
  state: "running" | "done" | "stopped" | "error";
  /** Missing when the emails themselves are the answer, because there is no AI. */
  answer?: string;
  /** Ids of the emails behind the answer. */
  refs: string[];
  error?: string;
  /** Seconds until a free plan's limit lets the request through. */
  waiting?: number;
};

const MAX_ENTRIES = 20;

/**
 * Questions and answers, kept in memory only: they are gone when the page is closed.
 * A question asked while mail is still being read waits for it, so the answer covers all of it.
 */
export function useAsk(ai: AiState, conversations: Conversation[], reading: boolean) {
  const [entries, setEntries] = useState<AskEntry[]>([]);
  const controllerRef = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const mail = useRef({ conversations, reading });
  mail.current = { conversations, reading };
  const waiting = useRef<Array<() => void>>([]);
  useEffect(() => {
    if (!reading) {
      waiting.current.splice(0).forEach((carryOn) => carryOn());
    }
  }, [reading]);
  /** The mail to answer from, once it has all been read. */
  const readMail = useCallback(async (signal: AbortSignal) => {
    if (mail.current.reading) {
      await new Promise<void>((resolve) => {
        waiting.current.push(resolve);
        signal.addEventListener("abort", () => resolve());
      });
    }
    signal.throwIfAborted();
    return mail.current.conversations;
  }, []);

  const ask = useCallback(
    async (question: string) => {
      const id = nextId.current++;
      const last = entries.find((entry) => entry.state === "done" && entry.answer);
      const previous: Exchange | undefined = last && { question: last.question, answer: last.answer! };
      const update = (patch: Partial<AskEntry>) => setEntries((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
      const add = (entry: Omit<AskEntry, "id" | "question">) => setEntries((current) => [{ id, question, ...entry }, ...current].slice(0, MAX_ENTRIES));

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const { signal } = controller;
      add({ state: "running", refs: [] });
      try {
        if (!ai.provider || !ai.usable) {
          const found = findEmails(await readMail(signal), question, Date.now(), previous);
          update({ state: "done", refs: found.slice(0, 5).map((item) => item.id) });
          return;
        }
        // Browsers only show the permission prompt right after a click, so it can't wait for the mail.
        if (!(await ai.permit())) {
          update({ state: "error", error: NO_PERMISSION });
          return;
        }
        const conversations = await readMail(signal);
        const result = await askMail({ question, conversations, provider: ai.provider, previous, signal, onWait: (seconds) => update({ waiting: seconds }) });
        update({ state: "done", waiting: undefined, ...result });
      } catch (error) {
        if (isAbortError(error) || controller.signal.aborted) {
          update({ state: "stopped", waiting: undefined });
          return;
        }
        // The matching emails are still worth showing when the AI fails.
        update({
          state: "error",
          waiting: undefined,
          error: describeAiError(error, "The AI couldn't answer."),
          refs: findEmails(mail.current.conversations, question, Date.now(), previous).slice(0, 3).map((item) => item.id)
        });
        if (changesAvailability(error)) {
          void ai.recheck();
        }
      }
    },
    [ai, entries, readMail]
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);
  const clear = useCallback(() => {
    controllerRef.current?.abort();
    setEntries([]);
  }, []);
  return { entries, ask, stop, clear };
}
