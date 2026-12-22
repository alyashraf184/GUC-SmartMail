import { Check, LogIn, RefreshCw, ScanSearch, Square, TriangleAlert } from "lucide-react";
import { formatAgo } from "./format";
import type { MailTabView } from "./hooks";
import { describeProgress, type SyncState } from "./syncState";

/** Errors the student fixes in the GUC mail tab itself. */
const mailTabErrors = new Set(["NoMailTab", "SignedOut", "SessionExpired", "TabUnavailable"]);

/** One quiet line: when mail was last checked, and a button to check now. */
export function MailCheckLine({ state, now, onCheck, onStop }: { state: SyncState; now: number; onCheck: () => void; onStop: () => void }) {
  const syncing = state.phase === "syncing";
  let text: string;
  if (syncing) {
    text = describeProgress(state.progress);
  } else if (state.phase === "stopped") {
    text = "Stopped. Showing the mail from last time.";
  } else if (state.lastSyncedAt) {
    text = `Mail checked ${formatAgo(state.lastSyncedAt, now)}`;
  } else {
    text = "Mail not checked yet";
  }
  return (
    <div className="check-line">
      <p role="status" aria-live="polite">
        {text}
      </p>
      <button type="button" className="icon-btn" aria-label={syncing ? "Stop checking" : "Check for new mail"} title={syncing ? "Stop" : "Check for new mail"} onClick={syncing ? onStop : onCheck}>
        {syncing ? <Square size={15} /> : <RefreshCw size={16} />}
      </button>
    </div>
  );
}

export function MailError({ state, onGoToMail }: { state: SyncState; onGoToMail: () => void }) {
  if (state.phase !== "error" || !state.error) {
    return null;
  }
  return (
    <div className="banner banner--error" role="alert">
      <TriangleAlert size={16} aria-hidden="true" />
      <span>{state.error.message}</span>
      {mailTabErrors.has(state.error.code) && (
        <button type="button" className="link" onClick={onGoToMail}>
          <LogIn size={13} aria-hidden="true" /> Go to GUC mail
        </button>
      )}
    </div>
  );
}

/** Shown when there is no mail to work with yet. */
export function FirstRun({ mailTab, stopped, onCheck, onGoToMail }: { mailTab: MailTabView; stopped: boolean; onCheck: () => void; onGoToMail: () => void }) {
  const ready = mailTab.status === "connected";
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <div className="first-run-head">
        <ScanSearch size={22} aria-hidden="true" />
        <h2 id="first-run-title">Your GUC mail, read for you</h2>
        <p>SmartMail reads your newest emails and tells you what is new, what you have to do and by when.</p>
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
            <strong>{ready ? "SmartMail reads your mail" : "SmartMail starts by itself"}</strong>
          </span>
        </li>
      </ol>

      {ready && (
        <button type="button" className="btn btn--primary btn--block" onClick={onCheck}>
          <ScanSearch size={16} aria-hidden="true" /> Read my mail
        </button>
      )}
      <p className="fine">{stopped ? "Stopped. Nothing was saved." : "Read-only: nothing is marked as read, moved or deleted, and the copy stays in this browser."}</p>
    </section>
  );
}

export function SkeletonList() {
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
