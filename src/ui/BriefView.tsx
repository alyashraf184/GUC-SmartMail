import { ExternalLink, ListChecks, Settings as SettingsIcon, Sparkles, Square, TriangleAlert } from "lucide-react";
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
  onOpenSettings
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
}) {
  const [count, setCount] = useState<number>(20);
  const running = state.phase === "running";
  const blocked = availability === "off" || availability === "checking" || availability.status === "unavailable" || availability.status === "needsKey";
  const byId = new Map(items.map((item) => [item.id, item]));

  return (
    <div className="view brief-view">
      <section className="toolbar" aria-label="Brief controls">
        <label className="field compact">
          <span>Summarize</span>
          <select value={count} disabled={running} onChange={(event) => setCount(Number(event.target.value))}>
            {BRIEF_SIZES.map((size) => (
              <option key={size} value={size}>
                last {size} emails
              </option>
            ))}
          </select>
        </label>
        {running ? (
          <button type="button" className="secondary-button stop-button" onClick={onStop}>
            <Square size={14} /> Stop
          </button>
        ) : (
          <button type="button" className="primary-button" disabled={blocked || items.length === 0} onClick={() => onGenerate(count)}>
            <Sparkles size={15} /> {brief ? "Regenerate" : "Generate"}
          </button>
        )}
      </section>

      <div className="provider-line">
        <span>{availability === "off" ? "AI is off" : providerLabel ? `Using ${providerLabel}` : "Checking AI..."}</span>
        <button type="button" className="link-button" onClick={onOpenSettings}>
          <SettingsIcon size={12} /> Change
        </button>
      </div>

      <AvailabilityNotice availability={availability} ai={ai} onOpenSettings={onOpenSettings} />

      {items.length === 0 && (
        <div className="empty-state">
          <Sparkles size={20} />
          <h2>Scan your inbox first</h2>
          <p>The brief covers emails from your latest scan. Go to Inbox and press Analyze.</p>
        </div>
      )}

      {state.phase === "running" && (
        <div className="status-line" role="status" aria-live="polite">
          <span className="pulse-dot loading" aria-hidden="true" />
          <span>{describeBriefProgress(state.progress)}</span>
        </div>
      )}
      {state.phase === "stopped" && !brief && <p className="status-line">Stopped.</p>}
      {state.phase === "error" && (
        <div className="banner error" role="alert">
          <TriangleAlert size={15} />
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
  } else if (availability === "checking") {
    return null;
  } else if (availability.status === "unavailable") {
    message = `${availability.reason} You can use a free cloud provider instead.`;
    action = "Choose a provider";
  } else if (availability.status === "needsKey") {
    message = `Add your free ${providerName} API key to use it.`;
    action = "Add key";
  } else if (availability.status === "downloadable" || availability.status === "downloading") {
    return (
      <p className="banner info">
        <span>
          Chrome downloads its on-device model the first time you generate a brief. It runs on this computer, so your mail never leaves it. The download can take a few
          minutes.
        </span>
      </p>
    );
  } else if (availability.status === "needsPermission") {
    return (
      <p className="banner info">
        <span>When you press Generate, Chrome will ask to let SmartMail contact {providerName}. Email text is sent there to be summarized.</span>
      </p>
    );
  }

  if (!message) {
    return null;
  }
  return (
    <div className="banner info">
      <span>{message}</span>
      <button type="button" className="link-button" onClick={onOpenSettings}>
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
      <button type="button" className="ref-chip" title={item?.subject} onClick={() => jumpTo(id)}>
        #{numbers.get(id)}
      </button>
    );
  };

  return (
    <article className="brief" aria-label="AI brief">
      {brief.bullets.length > 0 && (
        <section className="brief-section">
          <h3>Overview</h3>
          <ul className="brief-bullets">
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
        <section className="brief-section">
          <h3>
            <ListChecks size={13} /> To do
          </h3>
          <ul className="action-list">
            {withActions.flatMap((digest) =>
              digest.actions.map((action, index) => (
                <li key={`${digest.id}-${index}`}>
                  {action} <Ref id={digest.id} />
                </li>
              ))
            )}
          </ul>
        </section>
      )}

      <section className="brief-section">
        <h3>Each email</h3>
        <ol className="digest-list">
          {brief.digests.map((digest) => {
            const item = byId.get(digest.id);
            return item ? <DigestRow key={digest.id} digest={digest} item={item} n={numbers.get(digest.id)!} now={now} onOpen={() => onOpen(item)} /> : null;
          })}
        </ol>
      </section>

      <p className="footnote">
        Written by {brief.providerLabel} at {formatReceived(new Date(brief.generatedAt).toISOString(), now)}. AI can misread emails; check the email before acting on it.
      </p>
    </article>
  );
}

function DigestRow({ digest, item, n, now, onOpen }: { digest: EmailDigest; item: SmartMailItem; n: number; now: number; onOpen: () => void }) {
  return (
    <li className={`digest ${digest.importance}`} id={`digest-${digest.id}`}>
      <span className="digest-number">#{n}</span>
      <span className="digest-main">
        <span className="digest-meta">
          <strong>{item.sender}</strong>
          <time dateTime={item.receivedAt}>{formatReceived(item.receivedAt, now)}</time>
        </span>
        <span className="digest-subject">{item.subject}</span>
        <span className="digest-summary">
          {digest.summary}
          {!digest.fromAi && <em className="digest-note"> (local summary)</em>}
        </span>
      </span>
      <button type="button" className="icon-button" aria-label={`Open "${item.subject}" in Outlook`} title="Open in Outlook" disabled={!item.webLink} onClick={onOpen}>
        <ExternalLink size={14} />
      </button>
    </li>
  );
}

function describeBriefProgress(progress: BriefProgress) {
  if (progress.phase === "downloading") {
    return `Downloading Chrome's on-device model... ${Math.round(progress.fraction * 100)}%`;
  }
  if (progress.phase === "overview") {
    return "Writing the overview...";
  }
  return progress.total === 0 ? "Reading saved summaries..." : `Summarizing emails ${progress.done}/${progress.total}...`;
}
