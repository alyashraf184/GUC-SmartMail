import { CalendarPlus, CalendarX2, ExternalLink, X } from "lucide-react";
import { useMemo, useState } from "react";
import { fingerprint } from "../services/fingerprint";
import { dateKey, type Mark } from "../services/marks";
import type { SmartMailItem } from "../types";
import { toIcs, type CalendarEntry } from "../services/calendar";
import { collectDatedEntries, collectRemovedDates, type DatedEntry } from "./deadlineList";
import { downloadText } from "./download";
import { formatDue, formatTime, relativeWhen } from "./format";

export function DatesView({
  items,
  now,
  onOpen,
  onMark,
  onGoToToday
}: {
  items: SmartMailItem[];
  now: number;
  onOpen: (item: SmartMailItem) => void;
  onMark: (changes: Record<string, Mark | null>) => void;
  onGoToToday: () => void;
}) {
  const groups = useMemo(() => collectDatedEntries(items, now), [items, now]);
  const removed = useMemo(() => collectRemovedDates(items, now), [items, now]);
  const [saved, setSaved] = useState("");
  const entries = groups.flatMap((group) => group.entries);

  const addToCalendar = (chosen: DatedEntry[]) => {
    downloadText(chosen.length === 1 ? "smartmail-date.ics" : "smartmail-dates.ics", toIcs(chosen.map(toCalendarEntry), Date.now()), "text/calendar");
    setSaved(chosen.length === 1 ? `Saved "${chosen[0]!.item.subject}" as a calendar file. Open it to add the date.` : `Saved ${chosen.length} dates as one calendar file. Open it to add them.`);
  };

  const removedList = removed.length > 0 && (
    <section className="group" aria-labelledby="removed-title">
      <h2 className="group-head" id="removed-title">
        Removed <span className="num muted">{removed.length}</span>
      </h2>
      <ul className="removed">
        {removed.map((entry) => (
          <li key={entryKey(entry)}>
            <span dir="auto">
              <s className="num">{formatDue(entry.deadline)}</s> {entry.item.subject}
            </span>
            <button type="button" className="link" aria-label={`Put back ${formatDue(entry.deadline)}, ${entry.item.subject}`} onClick={() => onMark(marksFor(entry, null))}>
              Put back
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  if (groups.length === 0) {
    return (
      <div className="view">
        <div className="empty">
          <CalendarX2 size={22} aria-hidden="true" />
          <h2>No upcoming dates</h2>
          <p>{items.length > 0 ? "None of your recent emails mention a deadline or event ahead." : "Deadlines and events from your mail show up here once SmartMail has read it."}</p>
          {items.length === 0 && (
            <button type="button" className="link" onClick={onGoToToday}>
              Go to Today
            </button>
          )}
        </div>
        {removedList}
      </div>
    );
  }

  return (
    <div className="view">
      <div className="dates-tools">
        <button type="button" className="btn btn--secondary btn--block" onClick={() => addToCalendar(entries)}>
          <CalendarPlus size={16} aria-hidden="true" /> {entries.length === 1 ? "Add it to my calendar" : `Add all ${entries.length} to my calendar`}
        </button>
        <p className="fine" role="status">
          {saved || "Saves a file that Google, Outlook and Apple Calendar can open."}
        </p>
      </div>

      {groups.map((group) => (
        <section className="group" key={group.bucket} aria-labelledby={`bucket-${group.bucket}`}>
          <h2 className="group-head" id={`bucket-${group.bucket}`}>
            {group.bucket}
            <span className="num muted">{group.entries.length}</span>
          </h2>
          <ul className="timeline">
            {group.entries.map((entry) => (
              <DateRow key={entryKey(entry)} entry={entry} now={now} onOpen={onOpen} onAdd={() => addToCalendar([entry])} onRemove={() => onMark(marksFor(entry, "dismissed"))} />
            ))}
          </ul>
        </section>
      ))}
      {removedList}
      <p className="fine">Dates are read from the email text and can be wrong. Check the email before you rely on one.</p>
    </div>
  );
}

function DateRow({ entry, now, onOpen, onAdd, onRemove }: { entry: DatedEntry; now: number; onOpen: (item: SmartMailItem) => void; onAdd: () => void; onRemove: () => void }) {
  const { deadline, item, alsoIn } = entry;
  const due = new Date(deadline.due);
  const name = `${formatDue(deadline)}, ${item.subject}`;
  return (
    <li className={`when-row ${deadline.risk}`}>
      <span className="day-block" aria-hidden="true">
        <span className="day-name">{due.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        <span className="day-num num">{due.getDate()}</span>
        <span className="day-month">{due.toLocaleDateString("en-GB", { month: "short" })}</span>
      </span>
      <span className="when-main">
        <span className="when-kind">
          <span className={deadline.kind === "event" ? "kind event" : "kind deadline"}>{deadline.kind === "event" ? "Event" : "Deadline"}</span>
          <span className="num">{deadline.hasTime ? formatTime(due.getTime()) : deadline.kind === "deadline" ? "end of day" : "all day"}</span>
          <span className="muted">{relativeWhen(deadline, now)}</span>
        </span>
        <span className="when-title" dir="auto">
          {item.subject}
        </span>
        <span className="when-label" dir="auto">
          {deadline.label}
        </span>
        <span className="when-source">
          {item.sender}
          {alsoIn.length > 0 && ` · in ${alsoIn.length + 1} emails`}
        </span>
        <span className="when-actions">
          <button type="button" className="icon-btn" aria-label={`Add to my calendar: ${name}`} title="Add to my calendar" onClick={onAdd}>
            <CalendarPlus size={16} />
          </button>
          <button type="button" className="icon-btn" aria-label={`Open "${item.subject}" in Outlook`} title="Open in Outlook" disabled={!item.webLink} onClick={() => onOpen(item)}>
            <ExternalLink size={16} />
          </button>
          <button type="button" className="icon-btn" aria-label={`Remove this date: ${name}`} title="Wrong date, or not for me" onClick={onRemove}>
            <X size={16} />
          </button>
        </span>
      </span>
    </li>
  );
}

function entryKey({ item, deadline }: DatedEntry) {
  return `${item.id}-${deadline.kind}-${deadline.due}`;
}

/** The date is marked in every email that mentions it, or the reminder would bring it back. */
function marksFor({ item, alsoIn, deadline }: DatedEntry, mark: Mark | null) {
  return Object.fromEntries([item, ...alsoIn].map((email) => [dateKey(email.id, deadline), mark]));
}

function toCalendarEntry({ item, deadline }: DatedEntry): CalendarEntry {
  return {
    uid: fingerprint(`${item.conversationId ?? item.id}|${deadline.kind}|${deadline.due}`),
    kind: deadline.kind ?? "deadline",
    title: item.subject,
    due: deadline.due,
    hasTime: deadline.hasTime === true,
    description: `${deadline.label}\n\nFrom ${item.sender}. SmartMail read this date in the email, so check the email to be sure.`
  };
}
