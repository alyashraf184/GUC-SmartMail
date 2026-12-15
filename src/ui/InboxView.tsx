import { LogIn, RefreshCw, Sparkles, Square, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import type { MailCategory, SmartMailItem } from "../types";
import { categoryLabels, formatAgo } from "./format";
import { MailCard } from "./MailCard";
import { SCAN_LIMITS, type ScanLimit, type SenderMatch, type SenderPreference } from "./settings";
import { describeProgress, type SyncState } from "./syncState";

const filters: Array<{ id: MailCategory | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "academics", label: categoryLabels.academics },
  { id: "extracurriculars", label: categoryLabels.extracurriculars },
  { id: "languageCenters", label: "Centers" },
  { id: "internships", label: categoryLabels.internships },
  { id: "other", label: categoryLabels.other }
];

/** Errors the user fixes in the GUC mail tab itself. */
const mailTabErrors = new Set(["NoMailTab", "SignedOut", "SessionExpired", "TabUnavailable"]);

export function InboxView({
  items,
  state,
  scanLimit,
  now,
  onScanLimitChange,
  onAnalyze,
  onStop,
  onOpen,
  onGoToMail,
  getSenderPreference,
  onSenderPreference
}: {
  items: SmartMailItem[];
  state: SyncState;
  scanLimit: ScanLimit;
  now: number;
  onScanLimitChange: (limit: ScanLimit) => void;
  onAnalyze: () => void;
  onStop: () => void;
  onOpen: (item: SmartMailItem) => void;
  onGoToMail: () => void;
  getSenderPreference: (item: SmartMailItem) => SenderMatch;
  onSenderPreference: (item: SmartMailItem, preference: SenderPreference) => void;
}) {
  const [category, setCategory] = useState<MailCategory | "all">("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const syncing = state.phase === "syncing";

  const counts = useMemo(() => {
    const result: Partial<Record<MailCategory | "all", number>> = { all: items.length };
    items.forEach((item) => (result[item.category] = (result[item.category] ?? 0) + 1));
    return result;
  }, [items]);

  const visible = items.filter((item) => (category === "all" || item.category === category) && (!unreadOnly || item.isRead === false));

  return (
    <div className="view inbox-view">
      <section className="toolbar" aria-label="Scan controls">
        <label className="field compact">
          <span>Scan</span>
          <select value={scanLimit} disabled={syncing} onChange={(event) => onScanLimitChange(Number(event.target.value) as ScanLimit)}>
            {SCAN_LIMITS.map((limit) => (
              <option key={limit} value={limit}>
                {limit} newest
              </option>
            ))}
          </select>
        </label>
        {syncing ? (
          <button type="button" className="secondary-button stop-button" onClick={onStop}>
            <Square size={14} /> Stop
          </button>
        ) : (
          <button type="button" className="primary-button" onClick={onAnalyze}>
            {state.origin === "none" ? <Sparkles size={15} /> : <RefreshCw size={15} />}
            {state.origin === "none" ? "Analyze" : "Refresh"}
          </button>
        )}
      </section>

      <StatusLine state={state} now={now} count={items.length} />

      {state.phase === "error" && state.error && (
        <div className="banner error" role="alert">
          <TriangleAlert size={15} />
          <span>{state.error.message}</span>
          {mailTabErrors.has(state.error.code) && (
            <button type="button" className="link-button" onClick={onGoToMail}>
              <LogIn size={13} /> Go to GUC mail
            </button>
          )}
        </div>
      )}

      {items.length > 0 && (
        <nav className="chips" aria-label="Filter by category">
          {filters
            .filter((filter) => filter.id === "all" || counts[filter.id])
            .map((filter) => (
              <button type="button" key={filter.id} aria-pressed={category === filter.id} className={category === filter.id ? "chip active" : "chip"} onClick={() => setCategory(filter.id)}>
                {filter.label}
                <span className="chip-count">{counts[filter.id] ?? 0}</span>
              </button>
            ))}
          <label className="toggle">
            <input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />
            Unread
          </label>
        </nav>
      )}

      {syncing && items.length === 0 ? (
        <SkeletonList />
      ) : visible.length > 0 ? (
        <ul className="mail-list" aria-label="Emails ranked by priority">
          {visible.map((item, index) => (
            <MailCard
              key={item.id}
              item={item}
              index={index}
              now={now}
              expanded={expandedId === item.id}
              onToggle={() => setExpandedId((current) => (current === item.id ? null : item.id))}
              onOpen={() => onOpen(item)}
              senderPreference={getSenderPreference(item)}
              onSenderPreference={(preference) => onSenderPreference(item, preference)}
            />
          ))}
        </ul>
      ) : items.length > 0 ? (
        <div className="empty-state">
          <h2>Nothing here</h2>
          <p>No emails match this filter.</p>
        </div>
      ) : (
        !syncing && (
          <div className="empty-state">
            <Sparkles size={20} />
            <h2>Rank your GUC inbox</h2>
            <p>
              Press Analyze to read your newest emails through your open GUC mail tab. SmartMail never marks anything as read, and everything it fetches stays
              in this browser.
            </p>
          </div>
        )
      )}
    </div>
  );
}

function StatusLine({ state, now, count }: { state: SyncState; now: number; count: number }) {
  let text: string;
  if (state.phase === "syncing") {
    text = describeProgress(state.progress);
  } else if (state.phase === "stopped") {
    text = count > 0 ? "Stopped. Showing the previous results." : "Stopped.";
  } else if (state.origin === "live") {
    const fetched = state.stats?.fetched ?? 0;
    text = `${count} emails · ${fetched} new · synced ${formatAgo(state.lastSyncedAt, now)}`;
  } else if (state.origin === "cache") {
    text = `${count} emails from your last scan (${formatAgo(state.lastSyncedAt, now)})`;
  } else {
    text = "Not scanned yet";
  }

  return (
    <div className="status-line" role="status" aria-live="polite">
      <span className={state.phase === "syncing" ? "pulse-dot loading" : state.phase === "error" ? "pulse-dot error" : "pulse-dot"} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="mail-list skeleton" aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <div className="skeleton-card" key={key}>
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
          <span className="skeleton-line muted" />
        </div>
      ))}
    </div>
  );
}
