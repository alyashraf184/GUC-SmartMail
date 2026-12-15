import { BellOff, CalendarClock, Clock3, ExternalLink, ListChecks, Paperclip, Star } from "lucide-react";
import { useId } from "react";
import type { MailDeadline, SmartMailItem } from "../types";
import { categoryLabels, formatDue, formatReceived, relativeDue } from "./format";
import type { SenderMatch, SenderPreference } from "./settings";

/** Reasons worth showing as tags; deadline reasons are left out because the due chip shows them. */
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
  administration: "Administration",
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
  index,
  onToggle,
  onOpen,
  senderPreference,
  onSenderPreference
}: {
  item: SmartMailItem;
  now: number;
  expanded: boolean;
  index: number;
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

  return (
    <li className={`mail-card ${item.category}${expanded ? " expanded" : ""}${item.isRead === false ? " unread" : ""}`} style={{ "--delay": `${Math.min(index * 30, 240)}ms` } as React.CSSProperties}>
      <button type="button" className="mail-card-main" aria-expanded={expanded} aria-controls={detailId} onClick={onToggle}>
        <span className="card-top">
          <span className="category-pill">{categoryLabels[item.category]}</span>
          {tags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
          <ScoreRing value={item.priorityScore} />
        </span>
        <span className="card-sender">
          {item.isRead === false && <span className="unread-dot" aria-label="Unread" />}
          <strong>{item.sender}</strong>
          {role && <span className="role">{role}</span>}
          {item.hasAttachments && <Paperclip size={12} aria-label="Has attachment" />}
          <time dateTime={item.receivedAt}>{formatReceived(item.receivedAt, now)}</time>
        </span>
        <span className="card-subject">{item.subject}</span>
        <span className="card-summary">{item.summary}</span>
        {next && <DueChip deadline={next} now={now} />}
      </button>
      {expanded && (
        <MailDetail id={detailId} item={item} dates={dates} now={now} onOpen={onOpen} senderPreference={senderPreference} onSenderPreference={onSenderPreference} />
      )}
    </li>
  );
}

export function DueChip({ deadline, now }: { deadline: MailDeadline; now: number }) {
  return (
    <span className={`due-chip ${deadline.risk}`}>
      {deadline.kind === "event" ? <CalendarClock size={13} /> : <Clock3 size={13} />}
      {deadline.kind === "event" ? "" : "Due "}
      {formatDue(deadline)} · {relativeDue(deadline.due!, now)}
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
    <div className="mail-detail" id={id}>
      {dates.length > 0 && (
        <section>
          <h4>
            <CalendarClock size={13} /> Dates
          </h4>
          <ul className="date-list">
            {dates.map((deadline) => (
              <li className={deadline.risk} key={`${deadline.kind}-${deadline.due}`}>
                <span className="date-when">
                  <strong>{formatDue(deadline)}</strong>
                  <span>
                    {deadline.kind === "event" ? "event" : "deadline"} · {relativeDue(deadline.due!, now)}
                  </span>
                </span>
                <span className="date-label">{deadline.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {item.actionItems.length > 0 && (
        <section>
          <h4>
            <ListChecks size={13} /> To do
          </h4>
          <ul className="action-list">
            {item.actionItems.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h4>Message</h4>
        <p className="body-excerpt">{excerpt || "No text content."}</p>
      </section>
      <div className="detail-actions">
        <button
          type="button"
          className={preference === "vip" ? "secondary-button on" : "secondary-button"}
          aria-pressed={preference === "vip"}
          disabled={Boolean(viaRule)}
          title={ruleNote ?? `Always rank mail from ${item.sender} higher`}
          onClick={() => onSenderPreference(preference === "vip" ? "none" : "vip")}
        >
          <Star size={14} /> {preference === "vip" ? "Prioritized" : "Prioritize"}
        </button>
        <button
          type="button"
          className={preference === "muted" ? "secondary-button on" : "secondary-button"}
          aria-pressed={preference === "muted"}
          disabled={Boolean(viaRule)}
          title={ruleNote ?? `Rank mail from ${item.sender} at the bottom`}
          onClick={() => onSenderPreference(preference === "muted" ? "none" : "muted")}
        >
          <BellOff size={14} /> {preference === "muted" ? "Muted" : "Mute"}
        </button>
        <button type="button" className="secondary-button" onClick={onOpen} disabled={!item.webLink}>
          <ExternalLink size={14} /> Open in Outlook
        </button>
      </div>
    </div>
  );
}

function ScoreRing({ value }: { value: number }) {
  const tone = value >= 70 ? "high" : value >= 40 ? "mid" : "low";
  return (
    <span className={`score ${tone}`} style={{ "--score": value } as React.CSSProperties} aria-label={`Priority ${value} of 100`} title="Priority">
      {value}
    </span>
  );
}
