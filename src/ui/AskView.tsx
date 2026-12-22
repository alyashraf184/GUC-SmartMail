import { ArrowUp, MessageCircleQuestion, Square } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { cloudProviders, isCloudProvider } from "../ai/provider";
import type { EmailDigest } from "../ai/brief";
import type { Conversation } from "../services/threads";
import { AvailabilityNotice } from "./BriefCard";
import { EmailCard, type EmailActions } from "./EmailCard";
import type { AiSettings } from "./settings";
import { formatMoment } from "./format";
import { describeProgress, type SyncState } from "./syncState";
import type { AiState } from "./useAi";
import type { AskEntry } from "./useAsk";

export function AskView({
  entries,
  sync,
  hiddenCount,
  index,
  digests,
  courses,
  now,
  ai,
  settings,
  actions,
  onAsk,
  onStop,
  onClear,
  onOpenSettings
}: {
  entries: AskEntry[];
  sync: SyncState;
  /** Emails left out by the student's own rules. */
  hiddenCount: number;
  /** Conversations by the id of any of their emails. */
  index: Map<string, Conversation>;
  digests: Map<string, EmailDigest>;
  courses: string[];
  now: number;
  ai: AiState;
  settings: AiSettings;
  actions: EmailActions;
  onAsk: (question: string) => void;
  onStop: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [openCard, setOpenCard] = useState<string | null>(null);
  const inputId = useId();
  const running = entries.some((entry) => entry.state === "running");
  const reading = sync.phase === "syncing";
  const examples = ["What do I have to hand in this week?", courses[0] ? `What's new in ${courses[0]}?` : "Which exams are coming up?", "Was anything postponed or cancelled?"];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const question = draft.trim();
    if (question && !running) {
      onAsk(question);
      setDraft("");
    }
  };

  return (
    <div className="view ask">
      <form className="ask-form" onSubmit={submit}>
        <label htmlFor={inputId} className="brief-title">
          Ask your mail
        </label>
        <div className="ask-row">
          <input id={inputId} className="input" dir="auto" value={draft} maxLength={500} autoComplete="off" placeholder="When is the next quiz?" onChange={(event) => setDraft(event.target.value)} />
          {running ? (
            <button type="button" className="btn btn--secondary ask-send" aria-label="Stop" title="Stop" onClick={onStop}>
              <Square size={16} />
            </button>
          ) : (
            <button type="submit" className="btn btn--primary ask-send" aria-label="Ask" title="Ask" disabled={!draft.trim()}>
              <ArrowUp size={18} />
            </button>
          )}
        </div>
        <p className="fine" role="status">
          {reading ? describeProgress(sync.progress) : describeReach(sync, hiddenCount, now)}
        </p>
        <p className="fine">
          {!ai.usable
            ? "Without AI, SmartMail shows the emails that match your words."
            : isCloudProvider(settings.provider) && settings.provider !== "ollama"
              ? `Your question and the emails that match it (8 at most) are sent to ${cloudProviders[settings.provider].label}.`
              : "Answered on this computer. Nothing is sent anywhere."}
        </p>
      </form>

      <AvailabilityNotice availability={ai.availability} ai={settings} onOpenSettings={onOpenSettings} />

      {entries.length === 0 ? (
        <div className="examples">
          <p className="copy">
            <MessageCircleQuestion size={16} aria-hidden="true" /> For example:
          </p>
          {examples.map((example) => (
            <button key={example} type="button" className="source" onClick={() => onAsk(example)}>
              <span>{example}</span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <ol className="answers" aria-live="polite">
            {entries.map((entry) => {
              const emails = [...new Map(entry.refs.map((ref) => index.get(ref)).filter((item) => item !== undefined).map((item) => [item.threadId, item])).values()];
              return (
                <li key={entry.id} className="answer">
                  <h2 className="answer-question" dir="auto">
                    {entry.question}
                  </h2>
                  {entry.state === "running" && (
                    <p className="status-line">
                      <span className="spinner" aria-hidden="true" />
                      {reading ? "Reading your mail first..." : entry.waiting ? `The free limit was reached. Trying again in ${entry.waiting} seconds...` : "Looking for the answer..."}
                    </p>
                  )}
                  {entry.state === "stopped" && <p className="copy">Stopped.</p>}
                  {entry.state === "error" && (
                    <p className="banner banner--error" role="alert">
                      {entry.error}
                    </p>
                  )}
                  {entry.answer && (
                    <p className="point-text answer-text" dir="auto">
                      {entry.answer}
                    </p>
                  )}
                  {entry.state === "done" && !entry.answer && <p className="copy">{emails.length > 0 ? "These emails match:" : "No email matches that. Try other words."}</p>}
                  {emails.length > 0 && (
                    <ul className="mail-list">
                      {emails.map((item) => {
                        const key = `${entry.id}-${item.threadId}`;
                        return (
                          <EmailCard
                            key={key}
                            item={item}
                            digest={digests.get(item.threadId)}
                            isNew={false}
                            now={now}
                            expanded={openCard === key}
                            onToggle={() => setOpenCard((current) => (current === key ? null : key))}
                            actions={actions}
                          />
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="fine">
            {ai.usable && "AI can be wrong, so check the email. "}Questions are forgotten when you close the page.{" "}
            <button type="button" className="link" onClick={onClear}>
              Clear them now
            </button>
          </p>
        </>
      )}
    </div>
  );
}

/** How far back a question can look: "Searches your newest 150 emails, back to Mon 23 Nov." */
function describeReach({ messages, phase }: SyncState, hiddenCount: number, now: number) {
  const oldest = messages.at(-1);
  if (!oldest) {
    return "There is no mail to search yet.";
  }
  const reach = `Searches your newest ${messages.length} emails, back to ${formatMoment(Date.parse(oldest.receivedAt), now)}.`;
  const hidden = hiddenCount > 0 ? ` ${hiddenCount} hidden by your rules ${hiddenCount === 1 ? "is" : "are"} left out.` : "";
  return `${phase === "error" || phase === "stopped" ? "The last mail check didn't finish. " : ""}${reach}${hidden}`;
}
