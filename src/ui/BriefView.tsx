import { ExternalLink, Sparkles, Square, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Brief, BriefProgress, EmailDigest } from "../ai/brief";
import type { AiAvailability } from "../ai/provider";
import { cloudProviders, isCloudProvider } from "../ai/provider";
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

  return (
    <div className="view">
      <section className="brief-controls" aria-label="Brief">
        <div className="brief-row">
          <label className="brief-count">
            <span>Summarize the last</span>
            <select className="select select--compact" value={count} disabled={running} onChange={(event) => setCount(Number(event.target.value))}>
              {BRIEF_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} emails
                </option>
              ))}
            </select>
          </label>
          {running ? (
            <button type="button" className="btn btn--secondary" onClick={onStop}>
              <Square size={14} aria-hidden="true" /> Stop
            </button>
          ) : (
            <button type="button" className={brief ? "btn btn--secondary" : "btn btn--primary"} disabled={blocked} onClick={() => onGenerate(count)}>
              <Sparkles size={15} aria-hidden="true" /> {brief ? "Write again" : "Write brief"}
            </button>
          )}
        </div>
        <p className="provider">
          <span className={availability !== "off" && availability !== "checking" && !blocked ? "conn-dot" : "conn-dot off"} aria-hidden="true" />
          <span>{availability === "off" ? "AI is off" : providerLabel ? providerLabel : "Checking the AI..."}</span>
          <button type="button" className="link" onClick={onOpenSettings}>
            Change
          </button>
        </p>
      </section>

      <AvailabilityNotice availability={availability} ai={ai} onOpenSettings={onOpenSettings} />

      {state.phase === "running" && (
        <p className="status-line" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          {describeBriefProgress(state.progress)}
        </p>
      )}
      {state.phase === "stopped" && !brief && <p className="status-line">Stopped.</p>}
      {state.phase === "error" && (
        <div className="banner banner--error" role="alert">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>{state.message}</span>
        </div>
      )}

      {brief && <BriefResult brief={brief} byId={byId} now={now} onOpen={onOpen} />}
    </div>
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

function BriefResult({ brief, byId, now, onOpen }: { brief: Brief; byId: Map<string, SmartMailItem>; now: number; onOpen: (item: SmartMailItem) => void }) {
  const numbers = new Map(brief.digests.map((digest, index) => [digest.id, index + 1]));
  const withActions = brief.digests.filter((digest) => digest.actions.length > 0 && digest.importance !== "low");

  const jumpTo = (id: string) => {
    const element = document.getElementById(`digest-${id}`);
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.classList.add("flash");
    setTimeout(() => element?.classList.remove("flash"), 1200);
  };

  const Ref = ({ id }: { id: string }) => {
    const item = byId.get(id);
    return (
      <button type="button" className="ref mono" title={item?.subject} aria-label={`Email ${numbers.get(id)}: ${item?.subject ?? ""}`} onClick={() => jumpTo(id)}>
        {numbers.get(id)}
      </button>
    );
  };

  return (
    <article className="brief" aria-label="AI brief">
      {brief.bullets.length > 0 && (
        <section className="brief-block">
          <h2>Overview</h2>
          <ul className="bullets">
            {brief.bullets.map((bullet, index) => (
              <li key={index}>
                <span>{bullet.text}</span>
                {bullet.refs.map((id) => (
                  <Ref key={id} id={id} />
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {withActions.length > 0 && (
        <section className="brief-block">
          <h2>To do</h2>
          <ul className="todo">
            {withActions.flatMap((digest) =>
              digest.actions.map((action, index) => (
                <li key={`${digest.id}-${index}`}>
                  <span>{action}</span> <Ref id={digest.id} />
                </li>
              ))
            )}
          </ul>
        </section>
      )}

      <section className="brief-block">
        <h2>Email by email</h2>
        <ol className="digests">
          {brief.digests.map((digest) => {
            const item = byId.get(digest.id);
            return item ? <DigestRow key={digest.id} digest={digest} item={item} n={numbers.get(digest.id)!} now={now} onOpen={() => onOpen(item)} /> : null;
          })}
        </ol>
      </section>

      <p className="fine">
        Written by {brief.providerLabel} at {formatReceived(new Date(brief.generatedAt).toISOString(), now)}. AI can misread an email, so check it before you act.
      </p>
    </article>
  );
}

function DigestRow({ digest, item, n, now, onOpen }: { digest: EmailDigest; item: SmartMailItem; n: number; now: number; onOpen: () => void }) {
  return (
    <li className={`digest ${digest.importance}`} id={`digest-${digest.id}`}>
      <span className="digest-n mono">{n}</span>
      <span className="digest-main">
        <span className="digest-meta">
          <strong>{item.sender}</strong>
          <time className="mono" dateTime={item.receivedAt}>
            {formatReceived(item.receivedAt, now)}
          </time>
        </span>
        <span className="digest-subject">{item.subject}</span>
        <span className="digest-summary">
          {digest.summary}
          {!digest.fromAi && <em className="muted"> (local summary)</em>}
        </span>
      </span>
      <button type="button" className="icon-btn" aria-label={`Open "${item.subject}" in Outlook`} title="Open in Outlook" disabled={!item.webLink} onClick={onOpen}>
        <ExternalLink size={16} />
      </button>
    </li>
  );
}

function describeBriefProgress(progress: BriefProgress) {
  if (progress.phase === "downloading") {
    return `Downloading Chrome's on-device model, ${Math.round(progress.fraction * 100)}%`;
  }
  if (progress.phase === "overview") {
    return "Writing the overview...";
  }
  return progress.total === 0 ? "Reading saved summaries..." : `Summarizing email ${progress.done} of ${progress.total}...`;
}
