import { BellOff, CalendarClock, Clock3, ExternalLink, Paperclip, Star } from "lucide-react";
import { useId } from "react";
import type { MailDeadline, SmartMailItem } from "../types";
import { categoryLabels, formatDue, formatReceived, relativeDue } from "./format";
import type { SenderMatch, SenderPreference } from "./settings";

/** Reasons worth showing as tags; deadline reasons are left out because the due line shows them. */
const shownReasons = new Set([
  "your course",
  "VIP sender",
  "muted sender",
  "requires attention",
  "needs a response",
  "schedule change",
  "marked high importance"
]);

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

export function MailCard({
  item,
  now,
  expanded,
  onToggle,
  onOpen,
  senderPreference,
  onSenderPreference
}: {
  item: SmartMailItem;
  now: number;
  expanded: boolean;
  onToggle: () => void;
  onOpen: () => void;
  senderPreference: SenderMatch;
  onSenderPreference: (preference: SenderPreference) => void;
}) {
  const detailId = useId();
  const dates = upcomingDates(item);
  const next = dates.find((deadline) => deadline.kind === "deadline") ?? dates[0];
  const tags = item.reasons.filter((reason) => shownReasons.has(reason)).slice(0, 2);
  const role = roleLabels[item.senderRole];
  const unread = item.isRead === false;

  return (
    <li className={`card${expanded ? " is-open" : ""}${unread ? " is-unread" : ""}`}>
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
        <span className="card-subject">
          {unread && <span className="sr-only">Unread: </span>}
          {item.subject}
        </span>
        <span className="card-summary">{item.summary}</span>
        {(next || tags.length > 0) && (
          <span className="card-foot">
            {next && <DueChip deadline={next} now={now} />}
            {tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </span>
        )}
        <span className={`score num ${item.priorityScore >= 70 ? "high" : item.priorityScore >= 40 ? "mid" : "low"}`} aria-label={`Priority ${item.priorityScore} of 100`} title="Priority">
          {item.priorityScore}
        </span>
      </button>
      {expanded && (
        <MailDetail id={detailId} item={item} dates={dates} now={now} onOpen={onOpen} senderPreference={senderPreference} onSenderPreference={onSenderPreference} />
      )}
    </li>
  );
}

export function DueChip({ deadline, now }: { deadline: MailDeadline; now: number }) {
  return (
    <span className={`due ${deadline.risk}`}>
      {deadline.kind === "event" ? <CalendarClock size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
      <span>
        {deadline.kind === "event" ? "" : "Due "}
        {relativeDue(deadline.due!, now)}
      </span>
      <span className="due-date num">
        · {formatDue(deadline)}
      </span>
    </span>
  );
}

function MailDetail({
  id,
  item,
  dates,
  now,
  onOpen,
  senderPreference,
  onSenderPreference
}: {
  id: string;
  item: SmartMailItem;
  dates: MailDeadline[];
  now: number;
  onOpen: () => void;
  senderPreference: SenderMatch;
  onSenderPreference: (preference: SenderPreference) => void;
}) {
  const { preference, viaRule } = senderPreference;
  const ruleNote = viaRule ? `Set by "${viaRule}" in Settings` : undefined;
  const text = item.body || item.preview;
  const excerpt = text.length > 900 ? `${text.slice(0, 900).trim()}…` : text;

  return (
    <div className="detail" id={id}>
      {dates.length > 0 && (
        <section className="detail-block">
          <h3>Dates</h3>
          <ul className="dates">
            {dates.map((deadline) => (
              <li className={deadline.risk} key={`${deadline.kind}-${deadline.due}`}>
                <span className="dates-when">
                  <span className="num">{formatDue(deadline)}</span>
                  <span className="muted">
                    {deadline.kind === "event" ? "Event" : "Deadline"}, {relativeDue(deadline.due!, now)}
                  </span>
                </span>
                <span className="dates-label">{deadline.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {item.actionItems.length > 0 && (
        <section className="detail-block">
          <h3>To do</h3>
          <ul className="todo">
            {item.actionItems.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="detail-block">
        <h3>Message</h3>
        <p className="excerpt">{excerpt || "No text content."}</p>
      </section>
      <div className="detail-actions">
        <button type="button" className="btn btn--secondary btn--sm" onClick={onOpen} disabled={!item.webLink}>
          <ExternalLink size={14} aria-hidden="true" /> Open in Outlook
        </button>
        <span className="spacer" />
        <button
          type="button"
          className="icon-btn"
          aria-pressed={preference === "vip"}
          aria-label={preference === "vip" ? `Stop prioritizing ${item.sender}` : `Always prioritize ${item.sender}`}
          disabled={Boolean(viaRule)}
          title={ruleNote ?? (preference === "vip" ? "Prioritized sender" : "Always rank this sender higher")}
          onClick={() => onSenderPreference(preference === "vip" ? "none" : "vip")}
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
          onClick={() => onSenderPreference(preference === "muted" ? "none" : "muted")}
        >
          <BellOff size={16} />
        </button>
      </div>
    </div>
  );
}
