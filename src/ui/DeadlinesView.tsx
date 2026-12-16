import { CalendarX2, ExternalLink } from "lucide-react";
import { useMemo } from "react";
import type { SmartMailItem } from "../types";
import { collectDatedEntries } from "./deadlineList";
import { relativeDue } from "./format";

export function DeadlinesView({ items, now, onOpen, onGoToInbox }: { items: SmartMailItem[]; now: number; onOpen: (item: SmartMailItem) => void; onGoToInbox: () => void }) {
  const groups = useMemo(() => collectDatedEntries(items, now), [items, now]);

  if (groups.length === 0) {
    return (
      <div className="view">
        <div className="empty">
          <CalendarX2 size={22} aria-hidden="true" />
          <h2>No upcoming dates</h2>
          <p>{items.length > 0 ? "None of the scanned emails mention a deadline or event ahead." : "Deadlines and events found in your mail show up here after a scan."}</p>
          {items.length === 0 && (
            <button type="button" className="link" onClick={onGoToInbox}>
              Go to Inbox
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="view">
      {groups.map((group) => (
        <section className="group" key={group.bucket} aria-labelledby={`bucket-${group.bucket}`}>
          <h2 className="group-head" id={`bucket-${group.bucket}`}>
            {group.bucket}
            <span className="mono muted">{group.entries.length}</span>
          </h2>
          <ul className="timeline">
            {group.entries.map(({ deadline, item, alsoIn }) => {
              const due = new Date(deadline.due);
              return (
                <li className={`when-row ${deadline.risk}`} key={`${item.id}-${deadline.kind}-${deadline.due}`}>
                  <span className="day-block" aria-hidden="true">
                    <span className="day-name">{due.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                    <span className="day-num mono">{due.getDate()}</span>
                    <span className="day-month">{due.toLocaleDateString("en-GB", { month: "short" })}</span>
                  </span>
                  <span className="when-main">
                    <span className="when-kind">
                      <span className={deadline.kind === "event" ? "kind event" : "kind deadline"}>{deadline.kind === "event" ? "Event" : "Deadline"}</span>
                      <span className="mono">{deadline.hasTime ? due.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : deadline.kind === "deadline" ? "end of day" : "all day"}</span>
                      <span className="muted">{relativeDue(deadline.due, now)}</span>
                    </span>
                    <span className="when-title">{item.subject}</span>
                    <span className="when-label">{deadline.label}</span>
                    <span className="when-source">
                      {item.sender}
                      {alsoIn.length > 0 && ` · in ${alsoIn.length + 1} emails`}
                    </span>
                  </span>
                  <button type="button" className="icon-btn" aria-label={`Open "${item.subject}" in Outlook`} title="Open in Outlook" disabled={!item.webLink} onClick={() => onOpen(item)}>
                    <ExternalLink size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="fine">Dates are read from the email text and can be wrong. Check the email before you rely on one.</p>
    </div>
  );
}
