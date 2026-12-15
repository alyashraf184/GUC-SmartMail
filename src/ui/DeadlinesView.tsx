import { CalendarClock, CalendarX2, Clock3, ExternalLink } from "lucide-react";
import { useMemo } from "react";
import type { SmartMailItem } from "../types";
import { collectDatedEntries } from "./deadlineList";
import { formatDue, relativeDue } from "./format";

export function DeadlinesView({ items, now, onOpen }: { items: SmartMailItem[]; now: number; onOpen: (item: SmartMailItem) => void }) {
  const groups = useMemo(() => collectDatedEntries(items, now), [items, now]);

  if (groups.length === 0) {
    return (
      <div className="view">
        <div className="empty-state">
          <CalendarX2 size={20} />
          <h2>No upcoming dates</h2>
          <p>{items.length > 0 ? "None of the scanned emails mention an upcoming deadline or event." : "Scan your inbox first; deadlines and events found in your mail show up here."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="view deadlines-view">
      {groups.map((group) => (
        <section className="date-group" key={group.bucket} aria-label={group.bucket}>
          <h3>{group.bucket}</h3>
          <ul>
            {group.entries.map(({ deadline, item, alsoIn }) => (
              <li className={`date-row ${deadline.risk}`} key={`${item.id}-${deadline.kind}-${deadline.due}`}>
                <span className="date-icon" aria-hidden="true">
                  {deadline.kind === "event" ? <CalendarClock size={15} /> : <Clock3 size={15} />}
                </span>
                <span className="date-main">
                  <span className="date-when">
                    <strong>{formatDue(deadline)}</strong>
                    <span>{relativeDue(deadline.due, now)}</span>
                  </span>
                  <span className="date-title">{item.subject}</span>
                  <span className="date-label">{deadline.label}</span>
                  <span className="date-source">
                    {deadline.kind === "event" ? "Event" : "Deadline"} · {item.sender}
                    {alsoIn.length > 0 && ` · +${alsoIn.length} more email${alsoIn.length === 1 ? "" : "s"}`}
                  </span>
                </span>
                <button type="button" className="icon-button" aria-label={`Open "${item.subject}" in Outlook`} title="Open in Outlook" disabled={!item.webLink} onClick={() => onOpen(item)}>
                  <ExternalLink size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="footnote">Dates are read from email text and can be wrong. Check the email before relying on one.</p>
    </div>
  );
}
