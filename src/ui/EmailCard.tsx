import { BellOff, CalendarClock, Clock3, ExternalLink, EyeOff, MessagesSquare, Paperclip, Star, X } from "lucide-react";
import { useId } from "react";
import type { EmailDigest } from "../ai/brief";
import { isUpcoming } from "../services/deadlines";
import { dateKey, type Mark } from "../services/marks";
import type { Conversation } from "../services/threads";
import type { MailDeadline, SmartMailItem } from "../types";
import { categoryLabels, formatDue, formatReceived, relativeWhen, shortDue } from "./format";
import { ReplyDraft } from "./ReplyDraft";
import type { SenderMatch, SenderPreference } from "./settings";
import type { AiState } from "./useAi";

/** What the student can do with an email. */
export type EmailActions = {
  /** Writes reply drafts, when there is one. */
  ai: AiState;
  open(item: SmartMailItem): void;
  preference(item: SmartMailItem): SenderMatch;
  prefer(item: SmartMailItem, preference: SenderPreference): void;
  hideSender(item: SmartMailItem): void;
  /** Removes a date SmartMail read wrong, or puts it back. */
  mark(changes: Record<string, Mark | null>): void;
};

/** Reasons worth showing as tags; deadline reasons are left out because the due line shows them. */
const shownReasons = new Set(["your course", "VIP sender", "muted sender", "schedule change", "marked high importance"]);

const roleLabels: Partial<Record<SmartMailItem["senderRole"], string>> = {
  professor: "Professor",
  ta: "TA",
  administration: "Admin",
  official: "GUC",
  activity: "Activity"
};

export function upcomingDates(item: SmartMailItem): MailDeadline[] {
  return item.deadlines.filter((deadline) => deadline.risk !== "none" && deadline.due).sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
}

export function EmailCard({
  item,
  digest,
  isNew,
  now,
  expanded,
  onToggle,
  actions
}: {
  item: Conversation;
  /** The AI's reading of this email, when it has one. */
  digest?: EmailDigest;
  isNew: boolean;
  now: number;
  expanded: boolean;
  onToggle: () => void;
  actions: EmailActions;
}) {
  const detailId = useId();
  const dates = upcomingDates(item);
  const next = dates.find((deadline) => deadline.kind === "deadline") ?? dates[0];
  const tags = item.reasons.filter((reason) => shownReasons.has(reason)).slice(0, 2);
  const role = roleLabels[item.senderRole];
  const unread = item.isRead === false;

  return (
    <li className={`card${expanded ? " is-open" : ""}${unread ? " is-unread" : ""}`} id={cardId(item.threadId)}>
      <button type="button" className="card-main" aria-expanded={expanded} aria-controls={detailId} onClick={onToggle}>
        <span className="card-meta">
          <span className={`cat-dot ${item.category}`} title={categoryLabels[item.category]} aria-hidden="true" />
          <span className="card-sender">{item.sender}</span>
          {role && <span className="role">{role}</span>}
          {item.hasAttachments && <Paperclip size={13} className="clip" aria-label="Has attachment" />}
          <time className="card-time num" dateTime={item.receivedAt}>
            {formatReceived(item.receivedAt, now)}
          </time>
        </span>
        <span className="card-subject" dir="auto">
          {unread && <span className="sr-only">Unread: </span>}
          {item.subject}
        </span>
        <span className="card-summary" dir="auto">
          {digest?.summary ?? item.summary}
        </span>
        {(isNew || next || item.earlier.length > 0 || tags.length > 0) && (
          <span className="card-foot">
            {isNew && <span className="tag tag--new">New</span>}
            {next && <DueChip deadline={next} now={now} />}
            {item.earlier.length > 0 && (
              <span className="tag">
                <MessagesSquare size={13} aria-hidden="true" /> {item.earlier.length + 1} emails
              </span>
            )}
            {tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </span>
        )}
      </button>
      {expanded && <EmailDetail id={detailId} item={item} dates={dates} now={now} actions={actions} />}
    </li>
  );
}

/** Where a card lives in the page, so a source chip can scroll to it. */
export function cardId(threadId: string) {
  return `email-${threadId}`;
}

/** `short` fits the to-do list, where the chip has less room: "Due tomorrow, 11:59 PM". */
export function DueChip({ deadline, now, short = false }: { deadline: MailDeadline; now: number; short?: boolean }) {
  const icon = deadline.kind === "event" ? <CalendarClock size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />;
  if (short) {
    return (
      <span className={`due num ${deadline.risk}`}>
        {icon} Due {shortDue(deadline, now)}
      </span>
    );
  }
  return (
    <span className={`due ${deadline.risk}`}>
      {icon}
      <span>
        {deadline.kind === "event" ? "" : "Due "}
        {relativeWhen(deadline, now)}
      </span>
      <span className="due-date num">· {formatDue(deadline)}</span>
    </span>
  );
}

const MAX_TEXT = 6000;

function EmailDetail({ id, item, dates, now, actions }: { id: string; item: Conversation; dates: MailDeadline[]; now: number; actions: EmailActions }) {
  const removed = item.deadlines.filter((deadline) => deadline.dismissed && isUpcoming({ ...deadline, dismissed: false }, now));
  const markDate = (deadline: MailDeadline, mark: Mark | null) => actions.mark(Object.fromEntries([item, ...item.earlier].map((email) => [dateKey(email.id, deadline), mark])));
  return (
    <div className="detail" id={id}>
      {dates.length + removed.length > 0 && (
        <section className="detail-block">
          <h3>Dates</h3>
          <ul className="dates">
            {dates.map((deadline) => (
              <li className={deadline.risk} key={`${deadline.kind}-${deadline.due}`}>
                <span className="dates-when">
                  <span className="num">{formatDue(deadline)}</span>
                  <span className="muted">
                    {deadline.kind === "event" ? "Event" : "Deadline"}, {relativeWhen(deadline, now)}
                  </span>
                </span>
                <span className="dates-label" dir="auto">
                  {deadline.label}
                </span>
                <button type="button" className="icon-btn" aria-label={`Remove this date: ${formatDue(deadline)}`} title="Wrong date, or not for me" onClick={() => markDate(deadline, "dismissed")}>
                  <X size={15} />
                </button>
              </li>
            ))}
            {removed.map((deadline) => (
              <li key={`${deadline.kind}-${deadline.due}`}>
                <s className="num muted">{formatDue(deadline)}</s>
                <button type="button" className="link" aria-label={`Put back ${formatDue(deadline)}`} onClick={() => markDate(deadline, null)}>
                  Put back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="detail-block">
        <h3>Message</h3>
        <MessageText item={item} />
      </section>
      {item.earlier.map((email) => (
        <details className="earlier" key={email.id}>
          <summary>
            Earlier: {email.sender}, {formatReceived(email.receivedAt, now)}
          </summary>
          <MessageText item={email} />
        </details>
      ))}
      <ReplyDraft item={item} ai={actions.ai} />
      <div className="detail-actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => actions.open(item)} disabled={!item.webLink}>
          <ExternalLink size={14} aria-hidden="true" /> Open in Outlook
        </button>
        <span className="spacer" />
        <SenderButtons item={item} actions={actions} />
      </div>
    </div>
  );
}

function MessageText({ item }: { item: SmartMailItem }) {
  const text = item.body || item.preview;
  return (
    <p className="excerpt" dir="auto" tabIndex={0}>
      {(text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trim()}…` : text) || "No text content."}
    </p>
  );
}

function SenderButtons({ item, actions }: { item: SmartMailItem; actions: EmailActions }) {
  const { preference, viaRule } = actions.preference(item);
  const ruleNote = viaRule ? `Set by "${viaRule}" in Settings` : undefined;
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-pressed={preference === "vip"}
        aria-label={preference === "vip" ? `Stop prioritizing ${item.sender}` : `Always prioritize ${item.sender}`}
        disabled={Boolean(viaRule)}
        title={ruleNote ?? (preference === "vip" ? "Prioritized sender" : "Always rank this sender higher")}
        onClick={() => actions.prefer(item, preference === "vip" ? "none" : "vip")}
      >
        <Star size={16} fill={preference === "vip" ? "currentColor" : "none"} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-pressed={preference === "muted"}
        aria-label={preference === "muted" ? `Unmute ${item.sender}` : `Mute ${item.sender}`}
        disabled={Boolean(viaRule)}
        title={ruleNote ?? (preference === "muted" ? "Muted sender" : "Rank this sender at the bottom")}
        onClick={() => actions.prefer(item, preference === "muted" ? "none" : "muted")}
      >
        <BellOff size={16} />
      </button>
      <button type="button" className="icon-btn" aria-label={`Hide everything from ${item.sender}`} title="Hide everything from this sender" onClick={() => actions.hideSender(item)}>
        <EyeOff size={16} />
      </button>
    </>
  );
}
