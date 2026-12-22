import { Check, LogIn, RefreshCw, ScanSearch, Square, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import type { MailCategory, SmartMailItem } from "../types";
import { categoryLabels, formatAgo } from "./format";
import type { MailTabView } from "./hooks";
import { MailCard, upcomingDates } from "./MailCard";
import { SCAN_LIMITS, type ScanLimit, type SenderMatch, type SenderPreference } from "./settings";
import { describeProgress, type SyncState } from "./syncState";

type Focus = "all" | "unread" | "dated";

const categories: MailCategory[] = ["academics", "extracurriculars", "languageCenters", "internships", "other"];

/** Priority tiers, the way the list is grouped. */
const tiers = [
  { id: "high", title: "Needs you", min: 70 },
  { id: "mid", title: "Worth a look", min: 40 },
  { id: "low", title: "Everything else", min: 0 }
] as const;

/** Errors the user fixes in the GUC mail tab itself. */
const mailTabErrors = new Set(["NoMailTab", "SignedOut", "SessionExpired", "TabUnavailable"]);

export function InboxView({
  items,
  hiddenCount,
  onOpenHidden,
  state,
  mailTab,
  scanLimit,
  now,
  onScanLimitChange,
  onScan,
  onStop,
  onOpen,
  onGoToMail,
  getSenderPreference,
  onSenderPreference
}: {
  items: SmartMailItem[];
  hiddenCount: number;
  onOpenHidden: () => void;
  state: SyncState;
  mailTab: MailTabView;
  scanLimit: ScanLimit;
  now: number;
  onScanLimitChange: (limit: ScanLimit) => void;
  onScan: () => void;
  onStop: () => void;
  onOpen: (item: SmartMailItem) => void;
  onGoToMail: () => void;
  getSenderPreference: (item: SmartMailItem) => SenderMatch;
  onSenderPreference: (item: SmartMailItem, preference: SenderPreference) => void;
}) {
  const [focus, setFocus] = useState<Focus>("all");
  const [category, setCategory] = useState<MailCategory | "all">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const syncing = state.phase === "syncing";

  const counts = useMemo(
    () => ({
      all: items.length,
      unread: items.filter((item) => item.isRead === false).length,
      dated: items.filter((item) => upcomingDates(item).length > 0).length
    }),
    [items]
  );
  const categoryCounts = useMemo(() => {
    const result: Partial<Record<MailCategory, number>> = {};
    items.forEach((item) => (result[item.category] = (result[item.category] ?? 0) + 1));
    return result;
  }, [items]);

  const visible = items.filter(
    (item) =>
      (category === "all" || item.category === category) &&
      (focus === "all" || (focus === "unread" ? item.isRead === false : upcomingDates(item).length > 0))
  );
  const groups = tiers
    .map((tier, index) => ({ ...tier, items: visible.filter((item) => item.priorityScore >= tier.min && (index === 0 || item.priorityScore < tiers[index - 1]!.min)) }))
    .filter((group) => group.items.length > 0);

  const error = state.phase === "error" ? state.error : undefined;

  if (items.length === 0 && !syncing) {
    return (
      <div className="view">
        {error && <ErrorBanner message={error.message} showMailLink={mailTabErrors.has(error.code)} onGoToMail={onGoToMail} />}
        <FirstRun mailTab={mailTab} scanLimit={scanLimit} stopped={state.phase === "stopped"} onScanLimitChange={onScanLimitChange} onScan={onScan} onGoToMail={onGoToMail} />
      </div>
    );
  }

  return (
    <div className="view">
      <section className="scanbar" aria-label="Scan">
        <ScanStatus state={state} now={now} />
        <select className="select select--compact" aria-label="How many emails to scan" value={scanLimit} disabled={syncing} onChange={(event) => onScanLimitChange(Number(event.target.value) as ScanLimit)}>
          {SCAN_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit} newest
            </option>
          ))}
        </select>
        {syncing ? (
          <button type="button" className="btn btn--secondary btn--sm" onClick={onStop}>
            <Square size={14} aria-hidden="true" /> Stop
          </button>
        ) : (
          <button type="button" className="btn btn--secondary btn--sm" onClick={onScan}>
            <RefreshCw size={14} aria-hidden="true" /> Scan
          </button>
        )}
      </section>

      {error && <ErrorBanner message={error.message} showMailLink={mailTabErrors.has(error.code)} onGoToMail={onGoToMail} />}

      {items.length > 0 && (
        <div className="filters">
          <div className="seg" role="group" aria-label="Show">
            {(
              [
                ["all", "All"],
                ["unread", "Unread"],
                ["dated", "Dated"]
              ] as const
            ).map(([id, label]) => (
              <button type="button" key={id} className="seg-btn" aria-pressed={focus === id} onClick={() => setFocus(id)}>
                {label}
                <span className="num">{counts[id]}</span>
              </button>
            ))}
          </div>
          <select className="select select--compact" aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value as MailCategory | "all")}>
            <option value="all">Every category</option>
            {categories
              .filter((id) => categoryCounts[id])
              .map((id) => (
                <option key={id} value={id}>
                  {categoryLabels[id]} ({categoryCounts[id]})
                </option>
              ))}
          </select>
        </div>
      )}

      {syncing && items.length === 0 ? (
        <SkeletonList />
      ) : groups.length > 0 ? (
        groups.map((group) => (
          <section className="group" key={group.id} aria-labelledby={`tier-${group.id}`}>
            <h2 className="group-head" id={`tier-${group.id}`}>
              <span className={`tier-meter ${group.id}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {group.title}
              <span className="num muted">{group.items.length}</span>
            </h2>
            <ul className="mail-list">
              {group.items.map((item) => (
                <MailCard
                  key={item.id}
                  item={item}
                  now={now}
                  expanded={expandedId === item.id}
                  onToggle={() => setExpandedId((current) => (current === item.id ? null : item.id))}
                  onOpen={() => onOpen(item)}
                  senderPreference={getSenderPreference(item)}
                  onSenderPreference={(preference) => onSenderPreference(item, preference)}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <div className="empty">
          <h2>No emails in this filter</h2>
          <button
            type="button"
            className="link"
            onClick={() => {
              setFocus("all");
              setCategory("all");
            }}
          >
            Show every email
          </button>
        </div>
      )}

      {hiddenCount > 0 && (
        <p className="fine">
          {hiddenCount} {hiddenCount === 1 ? "email is" : "emails are"} hidden by your rules.{" "}
          <button type="button" className="link" onClick={onOpenHidden}>
            See the rules
          </button>
        </p>
      )}
    </div>
  );
}

function FirstRun({
  mailTab,
  scanLimit,
  stopped,
  onScanLimitChange,
  onScan,
  onGoToMail
}: {
  mailTab: MailTabView;
  scanLimit: ScanLimit;
  stopped: boolean;
  onScanLimitChange: (limit: ScanLimit) => void;
  onScan: () => void;
  onGoToMail: () => void;
}) {
  const ready = mailTab.status === "connected";
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <div className="first-run-head">
        <ScanSearch size={22} aria-hidden="true" />
        <h2 id="first-run-title">Rank your GUC inbox</h2>
        <p>SmartMail reads your newest emails and sorts them by what needs you: your courses, real due dates and replies people expect.</p>
      </div>

      <ol className="steps">
        <li className={ready ? "step done" : "step"}>
          <span className="step-n num" aria-hidden="true">
            {ready ? <Check size={14} /> : "1"}
          </span>
          <span className="step-body">
            <strong>{ready ? "GUC mail is open and signed in" : mailTab.status === "signedOut" ? "Sign in to GUC mail" : "Open GUC mail in a tab"}</strong>
            {!ready && mailTab.status !== "checking" && (
              <button type="button" className="link" onClick={onGoToMail}>
                {mailTab.status === "signedOut" ? "Go to the sign-in page" : "Open mail.guc.edu.eg"}
              </button>
            )}
          </span>
        </li>
        <li className="step">
          <span className="step-n num" aria-hidden="true">
            2
          </span>
          <span className="step-body">
            <strong>Choose how far back to look</strong>
            <select className="select" aria-label="How many emails to scan" value={scanLimit} onChange={(event) => onScanLimitChange(Number(event.target.value) as ScanLimit)}>
              {SCAN_LIMITS.map((limit) => (
                <option key={limit} value={limit}>
                  {limit} newest emails
                </option>
              ))}
            </select>
          </span>
        </li>
      </ol>

      <button type="button" className="btn btn--primary btn--block" onClick={onScan}>
        <ScanSearch size={16} aria-hidden="true" /> Scan inbox
      </button>
      <p className="fine">{stopped ? "Scan stopped. Nothing was saved." : "Read-only: nothing is marked as read, moved or deleted, and the copy stays in this browser."}</p>
    </section>
  );
}

function ScanStatus({ state, now }: { state: SyncState; now: number }) {
  let text: string;
  if (state.phase === "syncing") {
    text = describeProgress(state.progress);
  } else if (state.phase === "stopped") {
    text = "Stopped. Showing the last scan.";
  } else if (state.origin === "live") {
    const fetched = state.stats?.fetched ?? 0;
    text = `${capitalize(formatAgo(state.lastSyncedAt, now))} · ${fetched} new`;
  } else if (state.origin === "cache") {
    text = `Scanned ${formatAgo(state.lastSyncedAt, now)}`;
  } else {
    text = "Not scanned yet";
  }
  return (
    <p className="scan-status" role="status" aria-live="polite">
      {text}
    </p>
  );
}

function ErrorBanner({ message, showMailLink, onGoToMail }: { message: string; showMailLink: boolean; onGoToMail: () => void }) {
  return (
    <div className="banner banner--error" role="alert">
      <TriangleAlert size={16} aria-hidden="true" />
      <span>{message}</span>
      {showMailLink && (
        <button type="button" className="link" onClick={onGoToMail}>
          <LogIn size={13} aria-hidden="true" /> Go to GUC mail
        </button>
      )}
    </div>
  );
}

function SkeletonList() {
  return (
    <ul className="mail-list" aria-hidden="true">
      {[0, 1, 2, 3].map((key) => (
        <li className="skeleton" key={key}>
          <span />
          <span />
          <span />
        </li>
      ))}
    </ul>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
