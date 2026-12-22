import { Check, ChevronRight, ExternalLink, ListChecks, Mail, Sparkles, Square, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Brief, BriefProgress, EmailDigest, Importance } from "../ai/brief";
import type { AiAvailability } from "../ai/provider";
import { cloudProviders, isCloudProvider } from "../ai/provider";
import { deadlinesPassed } from "../services/deadlines";
import { taskKey, type Mark, type Marks } from "../services/marks";
import type { SmartMailItem } from "../types";
import { formatReceived } from "./format";
import type { AiSettings } from "./settings";
import type { BriefState } from "./useBrief";

export const BRIEF_SIZES = [10, 20, 30, 50] as const;

export function BriefView({
  items,
  now,
  ai,
  providerLabel,
  availability,
  state,
  brief,
  marks,
  onMark,
  onGenerate,
  onStop,
  onOpen,
  onOpenSettings,
  onGoToInbox
}: {
  items: SmartMailItem[];
  now: number;
  ai: AiSettings;
  providerLabel?: string;
  availability: AiAvailability | "checking" | "off";
  state: BriefState;
  brief: Brief | null;
  marks: Marks;
  onMark: (changes: Record<string, Mark | null>) => void;
  onGenerate: (count: number) => void;
  onStop: () => void;
  onOpen: (item: SmartMailItem) => void;
  onOpenSettings: () => void;
  onGoToInbox: () => void;
}) {
  const [count, setCount] = useState<number>(20);
  const running = state.phase === "running";
  const blocked = availability === "off" || availability === "checking" || availability.status === "unavailable" || availability.status === "needsKey";
  const byId = new Map(items.map((item) => [item.id, item]));

  if (items.length === 0) {
    return (
      <div className="view">
        <div className="empty">
          <Sparkles size={22} aria-hidden="true" />
          <h2>Scan your inbox first</h2>
          <p>The brief covers emails from your latest scan.</p>
          <button type="button" className="link" onClick={onGoToInbox}>
            Go to Inbox
          </button>
        </div>
      </div>
    );
  }

  const progress = state.phase === "running" ? state.progress : undefined;
  // Once a brief is on screen the controls shrink, so the overview starts on the first screen.
  const compact = Boolean(brief) && !running;

  return (
    <div className="view brief-view">
      <section className={compact ? "brief-head brief-head--compact" : "brief-head"} aria-labelledby="brief-title">
        <div className="brief-head-text">
          <h2 id="brief-title" className="brief-title">
            {brief ? "Your brief" : "Catch up in a minute"}
          </h2>
          <p className="brief-sub">
            {brief
              ? `${brief.digests.length} emails · written ${formatReceived(new Date(brief.generatedAt).toISOString(), now)}`
              : "The AI reads your latest emails and tells you what needs doing and what can wait."}
          </p>
        </div>

        <div className="brief-size">
          <span className="brief-size-label" id="brief-size-label">
            Emails to read
          </span>
          <div className="chips" role="radiogroup" aria-labelledby="brief-size-label">
            {BRIEF_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={count === size}
                className="chip num"
                disabled={running}
                onClick={() => setCount(size)}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        {running ? (
          <button type="button" className="btn btn--secondary btn--block btn--lg" onClick={onStop}>
            <Square size={15} aria-hidden="true" /> Stop
          </button>
        ) : (
          <button type="button" className={compact ? "btn btn--secondary btn--block" : "btn btn--primary btn--block btn--lg"} disabled={blocked} onClick={() => onGenerate(count)}>
            <Sparkles size={compact ? 15 : 17} aria-hidden="true" /> {brief ? `Write a new brief of ${count}` : "Write my brief"}
          </button>
        )}

        <p className="provider">
          <span className={availability !== "off" && availability !== "checking" && !blocked ? "conn-dot" : "conn-dot off"} aria-hidden="true" />
          <span className="provider-name">{availability === "off" ? "AI is off" : providerLabel ? providerLabel : "Checking the AI..."}</span>
          <button type="button" className="link" onClick={onOpenSettings}>
            Change
          </button>
        </p>
      </section>

      <AvailabilityNotice availability={availability} ai={ai} onOpenSettings={onOpenSettings} />

      {progress && <ProgressCard progress={progress} />}
      {state.phase === "stopped" && !brief && <p className="status-line">Stopped. Summaries finished so far are saved.</p>}
      {state.phase === "error" && (
        <div className="banner banner--error" role="alert">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>{state.message}</span>
          {!blocked && (
            <button type="button" className="link" onClick={() => onGenerate(count)}>
              Try again
            </button>
          )}
        </div>
      )}

      {brief && <BriefResult brief={brief} byId={byId} marks={marks} onMark={onMark} now={now} onOpen={onOpen} />}
    </div>
  );
}

function ProgressCard({ progress }: { progress: BriefProgress }) {
  const fraction =
    progress.phase === "downloading"
      ? progress.fraction
      : progress.phase === "overview" || progress.phase === "waiting"
        ? 1
        : progress.total === 0
          ? 0
          : (progress.done + (progress.working ?? 0) * 0.5) / progress.total;
  const step =
    progress.phase === "overview" ? "Step 2 of 2" : progress.phase === "summarizing" ? "Step 1 of 2" : progress.phase === "waiting" ? "Short pause" : "Getting ready";
  return (
    <section className="brief-progress" role="status" aria-live="polite">
      <div className="brief-progress-top">
        <span className="brief-progress-step">{step}</span>
        <span className="spinner" aria-hidden="true" />
      </div>
      <p className="brief-progress-text">{describeBriefProgress(progress)}</p>
      <div className="meter" aria-hidden="true">
        <span style={{ width: `${Math.max(4, Math.round(fraction * 100))}%` }} />
      </div>
    </section>
  );
}

function AvailabilityNotice({ availability, ai, onOpenSettings }: { availability: AiAvailability | "checking" | "off"; ai: AiSettings; onOpenSettings: () => void }) {
  const providerName = isCloudProvider(ai.provider) ? cloudProviders[ai.provider].label : "the AI provider";
  let message: string | undefined;
  let action = "Open Settings";

  if (availability === "off") {
    message = "Turn on an AI provider to get a written brief of your latest emails.";
    action = "Choose a provider";
  } else if (availability === "checking") {
    return null;
  } else if (availability.status === "unavailable") {
    message = `${availability.reason} A free cloud provider works instead.`;
    action = "Choose a provider";
  } else if (availability.status === "needsKey") {
    message = `Add your free ${providerName} API key to use it.`;
    action = "Add the key";
  } else if (availability.status === "downloadable" || availability.status === "downloading") {
    return (
      <p className="banner">
        The first brief downloads Chrome's on-device model, which can take a few minutes. It runs on this computer, so your mail stays here.
      </p>
    );
  } else if (availability.status === "needsPermission") {
    return <p className="banner">The browser will ask to let SmartMail contact {providerName}. Email text is sent there to be summarized.</p>;
  }

  if (!message) {
    return null;
  }
  return (
    <div className="banner">
      <span>{message}</span>
      <button type="button" className="link" onClick={onOpenSettings}>
        {action}
      </button>
    </div>
  );
}

const GROUPS: Array<{ importance: Importance; title: string }> = [
  { importance: "high", title: "Needs you" },
  { importance: "medium", title: "Worth knowing" },
  { importance: "low", title: "Low priority" }
];

function BriefResult({
  brief,
  byId,
  marks,
  onMark,
  now,
  onOpen
}: {
  brief: Brief;
  byId: Map<string, SmartMailItem>;
  marks: Marks;
  onMark: (changes: Record<string, Mark | null>) => void;
  now: number;
  onOpen: (item: SmartMailItem) => void;
}) {
  const todos = brief.digests
    .filter((digest) => digest.actions.length > 0 && digest.importance !== "low" && !deadlinesPassed(byId.get(digest.id)?.deadlines ?? [], now))
    .flatMap((digest) => digest.actions.map((action) => ({ key: taskKey(digest.id, action), action, id: digest.id })));
  const isDone = (key: string) => marks[key]?.mark === "done";

  const jumpTo = (id: string) => {
    const element = document.getElementById(`digest-${id}`);
    const folded = element?.closest("details");
    if (folded) {
      folded.open = true;
    }
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.classList.add("flash");
    setTimeout(() => element?.classList.remove("flash"), 1400);
  };

  const Source = ({ id }: { id: string }) => {
    const item = byId.get(id);
    if (!item) {
      return null;
    }
    return (
      <button type="button" className="source" title={item.subject} aria-label={`Show the email "${item.subject}" from ${item.sender}`} onClick={() => jumpTo(id)}>
        <Mail size={13} aria-hidden="true" />
        <span>{shortSender(item.sender)}</span>
      </button>
    );
  };


  return (
    <article className="brief" aria-label="AI brief">
      {brief.notice && (
        <p className="banner" role="status">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>{brief.notice}</span>
        </p>
      )}
      {brief.bullets.length > 0 && (
        <section className="brief-card brief-card--overview" aria-labelledby="brief-overview">
          <h3 id="brief-overview" className="brief-card-title">
            <Sparkles size={17} aria-hidden="true" /> What matters
          </h3>
          <ol className="points">
            {brief.bullets.map((bullet, index) => (
              <li key={index} className="point">
                <span className="point-n num" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="point-body">
                  <p className="point-text">{bullet.text}</p>
                  {bullet.refs.length > 0 && (
                    <div className="sources">
                      {bullet.refs.map((id) => (
                        <Source key={id} id={id} />
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {todos.length > 0 && (
        <section className="brief-card" aria-labelledby="brief-todo">
          <h3 id="brief-todo" className="brief-card-title">
            <ListChecks size={17} aria-hidden="true" /> To do
            <span className="count num">
              {todos.filter((todo) => !isDone(todo.key)).length} left
            </span>
          </h3>
          <ul className="todos">
            {todos.map((todo) => {
              const checked = isDone(todo.key);
              return (
                <li key={todo.key} className={checked ? "todo is-done" : "todo"}>
                  <button type="button" className="tick" role="checkbox" aria-checked={checked} aria-label={todo.action} onClick={() => onMark({ [todo.key]: checked ? null : "done" })}>
                    {checked && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                  </button>
                  <div className="todo-body">
                    <p className="todo-text">{todo.action}</p>
                    <Source id={todo.id} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="brief-emails" aria-labelledby="brief-emails">
        <h3 id="brief-emails" className="brief-section-title">
          Email by email
        </h3>
        {GROUPS.map(({ importance, title }) => {
          const digests = brief.digests.filter((digest) => digest.importance === importance && byId.has(digest.id));
          if (digests.length === 0) {
            return null;
          }
          const list = (
            <ul className="digests">
              {digests.map((digest) => {
                const item = byId.get(digest.id)!;
                return <DigestCard key={digest.id} digest={digest} item={item} now={now} onOpen={() => onOpen(item)} />;
              })}
            </ul>
          );
          return importance === "low" ? (
            <details key={importance} className="digest-group digest-group--low">
              <summary>
                <ChevronRight size={16} className="chev" aria-hidden="true" />
                {title} <span className="count num">{digests.length}</span>
              </summary>
              {list}
            </details>
          ) : (
            <div key={importance} className={`digest-group digest-group--${importance}`}>
              <h4 className="digest-group-title">
                <span className={`imp-dot ${importance}`} aria-hidden="true" />
                {title} <span className="count num">{digests.length}</span>
              </h4>
              {list}
            </div>
          );
        })}
      </section>

      <p className="fine">Written by {brief.providerLabel}. AI can misread an email, so check the email before you act on it.</p>
    </article>
  );
}

function DigestCard({ digest, item, now, onOpen }: { digest: EmailDigest; item: SmartMailItem; now: number; onOpen: () => void }) {
  return (
    <li className={`digest ${digest.importance}`} id={`digest-${digest.id}`}>
      <div className="digest-meta">
        <span className="digest-sender">{item.sender}</span>
        <time className="num" dateTime={item.receivedAt}>
          {formatReceived(item.receivedAt, now)}
        </time>
      </div>
      <p className="digest-subject">{item.subject}</p>
      <p className="digest-summary">
        {digest.summary}
        {!digest.fromAi && <span className="muted"> (SmartMail's own summary; the AI skipped this one)</span>}
      </p>
      {digest.actions.length > 0 && (
        <ul className="digest-actions">
          {digest.actions.map((action, index) => (
            <li key={index}>{action}</li>
          ))}
        </ul>
      )}
      <button type="button" className="link digest-open" disabled={!item.webLink} onClick={onOpen}>
        Open in Outlook <ExternalLink size={14} aria-hidden="true" />
      </button>
    </li>
  );
}

/** "Dr. Mona Hamdy" stays whole; long names are cut so a chip never wraps. */
function shortSender(sender: string) {
  const name = sender.trim();
  return name.length > 26 ? `${name.slice(0, 25).trim()}…` : name;
}

function describeBriefProgress(progress: BriefProgress) {
  if (progress.phase === "downloading") {
    return `Downloading Chrome's on-device model, ${Math.round(progress.fraction * 100)}%`;
  }
  if (progress.phase === "overview") {
    return "Writing the overview...";
  }
  if (progress.phase === "waiting") {
    return `The free limit was reached. Carrying on in ${progress.seconds} seconds...`;
  }
  if (progress.total === 0) {
    return "Reading saved summaries...";
  }
  if (progress.working) {
    const first = progress.done + 1;
    const last = progress.done + progress.working;
    return first === last ? `Summarizing email ${first} of ${progress.total}...` : `Summarizing emails ${first} to ${last} of ${progress.total}...`;
  }
  return `Summarized ${progress.done} of ${progress.total} emails`;
}
