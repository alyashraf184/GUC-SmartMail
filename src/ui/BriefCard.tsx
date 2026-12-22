import { Sparkles, Square, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { localDigest, localOverview, selectLatest, type Brief, type BriefProgress } from "../ai/brief";
import { cloudProviders, isCloudProvider, type AiAvailability } from "../ai/provider";
import type { Conversation } from "../services/threads";
import { isNewSince, type Visit } from "../services/visit";
import { formatMoment } from "./format";
import type { AiSettings } from "./settings";
import type { AiState } from "./useAi";
import type { BriefState } from "./useBrief";

type Scope = "new" | 10 | 20 | 50;
export const DEFAULT_BRIEF_SIZE = 20;
/** After a long break, "everything new" could be a whole semester. */
export const MAX_NEW = 50;

export function newConversations(conversations: Conversation[], visit: Visit | undefined) {
  return selectLatest(
    conversations.filter((conversation) => isNewSince(conversation, visit)),
    MAX_NEW
  );
}

/**
 * The brief: what the newest emails say, in a few points. Without a written one it shows
 * SmartMail's own pick of the same emails, so it is never empty.
 */
export function BriefCard({
  conversations,
  visit,
  now,
  settings,
  ai,
  state,
  brief,
  onGenerate,
  onStop,
  onOpenSettings,
  renderSource
}: {
  conversations: Conversation[];
  visit: Visit | undefined;
  now: number;
  settings: AiSettings;
  ai: AiState;
  state: BriefState;
  brief: Brief | null;
  onGenerate: (items: Conversation[], since?: number) => void;
  onStop: () => void;
  onOpenSettings: () => void;
  renderSource: (id: string) => ReactNode;
}) {
  const [picked, setPicked] = useState<Scope | null>(null);
  const fresh = newConversations(conversations, visit);
  // Mail the brief on screen doesn't know about yet.
  const arrived = brief ? conversations.filter((conversation) => Date.parse(conversation.receivedAt) > brief.generatedAt) : [];
  const scope: Scope = picked === "new" && fresh.length === 0 ? DEFAULT_BRIEF_SIZE : (picked ?? (fresh.length > 0 ? "new" : DEFAULT_BRIEF_SIZE));
  const covered = scope === "new" ? fresh : selectLatest(conversations, scope);
  const running = state.phase === "running";
  const write = () => onGenerate(covered, scope === "new" ? visit?.since : undefined);

  const bullets = brief?.bullets ?? localOverview(covered, covered.map(localDigest));
  const since = brief ? brief.since : scope === "new" ? visit?.since : undefined;
  const count = brief ? brief.digests.length : covered.length;

  return (
    <section className="brief-card brief-card--overview" aria-labelledby="brief-title">
      <div className="brief-head-text">
        <h2 id="brief-title" className="brief-title">
          {since ? `Since you last looked` : "Your latest mail"}
        </h2>
        <p className="brief-sub">
          {since ? `${count} new ${count === 1 ? "email" : "emails"} after ${formatMoment(since, now)}` : `${count} newest ${count === 1 ? "email" : "emails"}`}
          {brief ? ` · written ${formatMoment(brief.generatedAt, now)}` : !since && visit?.since ? ` · nothing new since ${formatMoment(visit.since, now)}` : ""}
        </p>
      </div>

      {brief?.notice && (
        <p className="banner" role="status">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>{brief.notice}</span>
        </p>
      )}

      {bullets.length > 0 ? (
        <ol className="points">
          {bullets.map((bullet, index) => (
            <li key={index} className="point">
              <span className="point-n num" aria-hidden="true">
                {index + 1}
              </span>
              <div className="point-body">
                <p className="point-text" dir="auto">
                  {bullet.text}
                </p>
                {bullet.refs.length > 0 && <div className="sources">{bullet.refs.map(renderSource)}</div>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="copy">Nothing in these emails needs you.</p>
      )}

      {arrived.length > 0 && !running && ai.usable && (
        <div className="banner" role="status">
          <span>
            {arrived.length} {arrived.length === 1 ? "email" : "emails"} arrived after this brief.
          </span>
          <button type="button" className="link" onClick={write}>
            Update it
          </button>
        </div>
      )}

      {state.phase === "running" && <ProgressCard progress={state.progress} />}
      {state.phase === "stopped" && <p className="status-line">Stopped. Summaries finished so far are saved.</p>}
      {state.phase === "error" && (
        <div className="banner banner--error" role="alert">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>{state.message}</span>
          {ai.usable && (
            <button type="button" className="link" onClick={write}>
              Try again
            </button>
          )}
        </div>
      )}
      <AvailabilityNotice availability={ai.availability} ai={settings} onOpenSettings={onOpenSettings} />

      <div className="brief-tools">
        <div className="chips" role="radiogroup" aria-label="Emails the brief covers">
          {(fresh.length > 0 ? (["new", 10, 20, 50] as const) : ([10, 20, 50] as const)).map((option) => (
            <button key={option} type="button" role="radio" aria-checked={scope === option} className="chip num" disabled={running} onClick={() => setPicked(option)}>
              {option === "new" ? `New (${fresh.length})` : `Last ${option}`}
            </button>
          ))}
        </div>
        {running ? (
          <button type="button" className="btn btn--secondary btn--block" onClick={onStop}>
            <Square size={15} aria-hidden="true" /> Stop
          </button>
        ) : (
          ai.availability !== "off" && (
            <button type="button" className={brief ? "btn btn--secondary btn--block" : "btn btn--primary btn--block"} disabled={!ai.usable || covered.length === 0} onClick={write}>
              <Sparkles size={15} aria-hidden="true" /> {brief ? "Write it again" : "Write my brief"}
            </button>
          )
        )}
        <p className="provider">
          <span className={ai.usable ? "conn-dot" : "conn-dot off"} aria-hidden="true" />
          <span className="provider-name">{ai.availability === "off" ? "AI is off" : (ai.provider?.label ?? "Checking the AI...")}</span>
          <button type="button" className="link" onClick={onOpenSettings}>
            Change
          </button>
        </p>
        <p className="fine">
          {brief
            ? `Written by ${brief.providerLabel}. AI can misread an email, so check the email before you act on it.`
            : "SmartMail picked these points with simple rules, without AI."}
        </p>
      </div>
    </section>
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
  return (
    <div className="brief-progress" role="status" aria-live="polite">
      <p className="brief-progress-text">
        <span className="spinner" aria-hidden="true" />
        {describeBriefProgress(progress)}
      </p>
      <div className="meter" aria-hidden="true">
        <span style={{ width: `${Math.max(4, Math.round(fraction * 100))}%` }} />
      </div>
    </div>
  );
}

export function describeBriefProgress(progress: BriefProgress) {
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
    return first === last ? `Reading email ${first} of ${progress.total}...` : `Reading emails ${first} to ${last} of ${progress.total}...`;
  }
  return `Read ${progress.done} of ${progress.total} emails`;
}

export function AvailabilityNotice({ availability, ai, onOpenSettings }: { availability: AiAvailability | "checking" | "off"; ai: AiSettings; onOpenSettings: () => void }) {
  const providerName = isCloudProvider(ai.provider) ? cloudProviders[ai.provider].label : "the AI provider";
  let message: string | undefined;
  let action = "Open Settings";

  if (availability === "off") {
    message = "Turn on an AI provider to get this written in plain sentences.";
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
    return <p className="banner">The first use downloads Chrome's on-device model, which can take a few minutes. It runs on this computer, so your mail stays here.</p>;
  } else if (availability.status === "needsPermission") {
    return <p className="banner">The browser will ask to let SmartMail contact {providerName}. Email text is sent there to be read.</p>;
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
