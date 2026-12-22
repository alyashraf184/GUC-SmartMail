import { Check, Copy, PenLine, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cloudProviders, isCloudProvider } from "../ai/provider";
import { draftReply } from "../ai/reply";
import type { Conversation } from "../services/threads";
import { copyText } from "./clipboard";
import { isAbortError } from "./syncState";
import { changesAvailability, describeAiError, NO_PERMISSION, type AiState } from "./useAi";

/** Writes a reply to copy into Outlook. SmartMail has no way to send email, on purpose. */
export function ReplyDraft({ item, ai }: { item: Conversation; ai: AiState }) {
  const [open, setOpen] = useState(false);
  const [wish, setWish] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<{ phase: "idle" | "writing" | "copied" | "error"; text?: string }>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const ids = { wish: useId(), draft: useId() };
  useEffect(() => () => controllerRef.current?.abort(), []);

  if (!ai.usable || !ai.provider) {
    return null;
  }
  if (!open) {
    return (
      <button type="button" className="btn btn--quiet btn--sm reply-open" onClick={() => setOpen(true)}>
        <PenLine size={14} aria-hidden="true" /> Draft a reply
      </button>
    );
  }

  const { provider } = ai;
  const write = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus({ phase: "writing" });
    try {
      if (!(await ai.permit())) {
        setStatus({ phase: "error", text: NO_PERMISSION });
        return;
      }
      setDraft(await draftReply({ item, wish, provider, signal: controller.signal, onWait: (seconds) => setStatus({ phase: "writing", text: `The free limit was reached. Trying again in ${seconds} seconds...` }) }));
      setStatus({ phase: "idle" });
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        setStatus({ phase: "idle" });
        return;
      }
      setStatus({ phase: "error", text: describeAiError(error, "The AI couldn't write a draft.") });
      if (changesAvailability(error)) {
        void ai.recheck();
      }
    }
  };

  const copy = async () => {
    const field = document.getElementById(ids.draft) as HTMLTextAreaElement | null;
    setStatus((await copyText(draft ?? "", field)) ? { phase: "copied" } : { phase: "error", text: "The browser didn't allow copying. Select the text and press Ctrl+C." });
  };

  const isCloud = isCloudProvider(provider.id) && provider.id !== "ollama";
  return (
    <section className="reply" aria-label="Draft a reply">
      <div className="field">
        <label htmlFor={ids.wish}>What do you want to say?</label>
        <textarea id={ids.wish} className="input" dir="auto" rows={2} maxLength={600} value={wish} placeholder="I'll bring the signed form on Sunday" onChange={(event) => setWish(event.target.value)} />
      </div>
      {status.phase === "writing" ? (
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => controllerRef.current?.abort()}>
          <Square size={14} aria-hidden="true" /> Stop
        </button>
      ) : (
        <button type="button" className={draft === null ? "btn btn--primary btn--sm" : "btn btn--secondary btn--sm"} onClick={() => void write()}>
          <PenLine size={14} aria-hidden="true" /> {draft === null ? "Write a draft" : "Write it again"}
        </button>
      )}
      {status.phase === "writing" && (
        <p className="status-line" role="status">
          <span className="spinner" aria-hidden="true" /> {status.text ?? "Writing..."}
        </p>
      )}
      {status.phase === "error" && (
        <p className="banner banner--error" role="alert">
          {status.text}
        </p>
      )}
      {draft !== null && (
        <>
          <div className="field">
            <label htmlFor={ids.draft}>Draft</label>
            <textarea id={ids.draft} className="input" dir="auto" rows={8} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </div>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => void copy()}>
            {status.phase === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {status.phase === "copied" ? "Copied" : "Copy"}
          </button>
        </>
      )}
      <p className="fine">
        SmartMail can't send email. Copy the draft, press Reply in Outlook, paste it there and read it once more.
        {isCloud ? ` This email and your note are sent to ${cloudProviders[provider.id as keyof typeof cloudProviders].label} to write it.` : ""}
      </p>
    </section>
  );
}
