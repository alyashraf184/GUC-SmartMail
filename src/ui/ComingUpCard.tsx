import { CalendarClock, CalendarPlus, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toIcs, type CalendarEntry } from "../services/calendar";
import type { DatedEntry } from "../services/comingUp";
import { fingerprint } from "../services/fingerprint";
import { dateKey, type Mark } from "../services/marks";
import { downloadText } from "./download";
import { formatDue, formatTime, relativeWhen } from "./format";

/** Rows shown before "Show all". */
const FIRST = 4;

/** Quizzes, exams, lectures and other dates that aren't tasks, so the to-do list doesn't have them. */
export function ComingUpCard({
  entries,
  calendar,
  now,
  onMark,
  renderSource
}: {
  entries: DatedEntry[];
  /** Everything worth a place in a calendar: these entries and the open tasks' deadlines. */
  calendar: DatedEntry[];
  now: number;
  onMark: (changes: Record<string, Mark | null>) => void;
  renderSource: (id: string) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const [removed, setRemoved] = useState<DatedEntry | null>(null);
  const [saved, setSaved] = useState("");
  const visible = all || entries.length <= FIRST + 1 ? entries : entries.slice(0, FIRST);

  const save = (chosen: DatedEntry[]) => {
    downloadText(chosen.length === 1 ? "smartmail-date.ics" : "smartmail-dates.ics", toIcs(chosen.map(toCalendarEntry), Date.now()), "text/calendar");
    setSaved(chosen.length === 1 ? `Saved "${chosen[0]!.item.subject}" as a calendar file. Open it to add the date.` : `Saved ${chosen.length} dates as one calendar file. Open it to add them.`);
  };

  return (
    <section className="brief-card" aria-labelledby="coming-title">
      <h2 id="coming-title" className="brief-card-title">
        <CalendarClock size={17} aria-hidden="true" /> Coming up
        {entries.length > 0 && <span className="count num">{entries.length}</span>}
      </h2>
      <p className="copy">{entries.length > 0 ? "Quizzes, exams and other dates your emails mention." : "Your newest emails mention no quizzes, exams or events ahead."}</p>

      {visible.length > 0 && (
        <ul className="timeline">
          {visible.map((entry) => (
            <DateRow
              key={entryKey(entry)}
              entry={entry}
              now={now}
              source={renderSource(entry.item.id)}
              onSave={() => save([entry])}
              onRemove={() => {
                onMark(marksFor(entry, "dismissed"));
                setRemoved(entry);
              }}
            />
          ))}
        </ul>
      )}
      {visible.length < entries.length && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          Show all {entries.length}
        </button>
      )}
      {removed && (
        <p className="status-line" role="status">
          Removed.
          <button
            type="button"
            className="link"
            onClick={() => {
              onMark(marksFor(removed, null));
              setRemoved(null);
            }}
          >
            Undo
          </button>
        </p>
      )}

      {calendar.length > 0 && (
        <div className="dates-tools">
          <button type="button" className="btn btn--secondary btn--block" onClick={() => save(calendar)}>
            <CalendarPlus size={16} aria-hidden="true" /> {calendar.length === 1 ? "Add the date to my calendar" : `Add all ${calendar.length} dates to my calendar`}
          </button>
          <p className="fine" role="status">
            {saved || "Includes your tasks' deadlines, in a file that Google, Outlook and Apple Calendar can open. Dates can be misread, so check the email first."}
          </p>
        </div>
      )}
    </section>
  );
}

function DateRow({ entry: { deadline, item }, now, source, onSave, onRemove }: { entry: DatedEntry; now: number; source: ReactNode; onSave: () => void; onRemove: () => void }) {
  const due = new Date(deadline.due);
  const name = `${formatDue(deadline)}, ${item.subject}`;
  const time = deadline.hasTime ? formatTime(due.getTime()) : "";
  const when = deadline.kind === "deadline" ? `Due ${time || "by the end of the day"}` : time;
  return (
    <li className={`when-row ${deadline.risk}`}>
      <span className="day-block" aria-hidden="true">
        <span className="day-name">{due.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        <span className="day-num num">{due.getDate()}</span>
        <span className="day-month">{due.toLocaleDateString("en-GB", { month: "short" })}</span>
      </span>
      <div className="when-main">
        <p className="when-title" dir="auto">
          <span className="sr-only">{formatDue(deadline)}: </span>
          {item.subject}
        </p>
        <p className="when-kind num">{[when, relativeWhen(deadline, now)].filter(Boolean).join(" · ")}</p>
        <p className="when-label" dir="auto">
          {deadline.label}
        </p>
        <div className="sources">{source}</div>
      </div>
      <div className="when-actions">
        <button type="button" className="icon-btn" aria-label={`Remove this date: ${name}`} title="Wrong date, or not for me" onClick={onRemove}>
          <X size={15} />
        </button>
        <button type="button" className="icon-btn" aria-label={`Add to my calendar: ${name}`} title="Add to my calendar" onClick={onSave}>
          <CalendarPlus size={16} />
        </button>
      </div>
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
