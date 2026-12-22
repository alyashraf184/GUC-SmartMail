import { Trash2 } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { parseList, SCAN_LIMITS, type PanelSettings, type ScanLimit } from "./settings";

export function SettingsView({
  settings,
  onSave,
  onClearCache,
  onAllowReminders,
  shortcut,
  children
}: {
  settings: PanelSettings;
  onSave: (settings: PanelSettings) => Promise<void>;
  onClearCache: () => Promise<void>;
  /** Asks the browser for permission to show notifications. */
  onAllowReminders: () => Promise<boolean>;
  /** Reads the keyboard shortcut and opens the browser's shortcut page. */
  shortcut?: { get(): Promise<string | null>; change(): void };
  /** Extra sections (the AI provider settings plug in here). */
  children?: ReactNode;
}) {
  const [courses, setCourses] = useState(settings.profile.courses.join(", "));
  const [vip, setVip] = useState(settings.profile.vipSenders.join("\n"));
  const [muted, setMuted] = useState(settings.profile.mutedSenders.join("\n"));
  const [ignored, setIgnored] = useState(settings.profile.ignoredSenders.join("\n"));
  const [ignoreMusic, setIgnoreMusic] = useState(settings.profile.ignoreMusic);
  const [rankStatus, setRankStatus] = useState("");
  const [hideStatus, setHideStatus] = useState("");
  const [privacyStatus, setPrivacyStatus] = useState("");
  const [remindStatus, setRemindStatus] = useState("");
  const ids = { scan: useId(), courses: useId(), vip: useId(), muted: useId(), ignored: useId(), music: useId(), remind: useId() };

  const saveProfile = async () => {
    await onSave({
      ...settings,
      profile: { ...settings.profile, courses: parseList(courses), vipSenders: parseList(vip), mutedSenders: parseList(muted) }
    });
    setRankStatus("Saved. Your mail is ranked again.");
  };

  const saveHidden = async () => {
    await onSave({ ...settings, profile: { ...settings.profile, ignoredSenders: parseList(ignored), ignoreMusic } });
    setHideStatus("Saved. Matching mail is hidden.");
  };

  const toggleReminders = async (remind: boolean) => {
    // The permission prompt has to come straight from the click, so it goes first.
    if (remind && !(await onAllowReminders())) {
      setRemindStatus("The browser didn't allow notifications, so reminders stay off.");
      return;
    }
    await onSave({ ...settings, remind });
    setRemindStatus(remind ? "Reminders are on for the dates SmartMail knows about." : "Reminders are off.");
  };

  const clearCache = async () => {
    await onClearCache();
    setPrivacyStatus("Stored mail, AI summaries and ticks are gone from this browser.");
  };

  return (
    <div className="view settings">
      <section className="panel-card" aria-labelledby="set-mail">
        <h2 id="set-mail">Mail</h2>
        <div className="field">
          <label htmlFor={ids.scan}>How far back to read</label>
          <select id={ids.scan} className="select" value={settings.scanLimit} onChange={(event) => void onSave({ ...settings, scanLimit: Number(event.target.value) as ScanLimit })}>
            {SCAN_LIMITS.map((limit) => (
              <option key={limit} value={limit}>
                {limit} newest emails
              </option>
            ))}
          </select>
          <p className="hint">SmartMail checks for new mail every time you open it and when you come back to it, never in the background.</p>
        </div>
      </section>

      <section className="panel-card" aria-labelledby="set-ranking">
        <h2 id="set-ranking">Ranking</h2>
        <div className="field">
          <label htmlFor={ids.courses}>Your courses</label>
          <input id={ids.courses} className="input" value={courses} onChange={(event) => setCourses(event.target.value)} placeholder="CSEN 704, DMET 502" />
          <p className="hint">Emails about these rank higher. Separate them with commas.</p>
        </div>
        <div className="field">
          <label htmlFor={ids.vip}>Always prioritize</label>
          <textarea id={ids.vip} className="input" value={vip} onChange={(event) => setVip(event.target.value)} placeholder={"Dr. Mona Hamdy\nstudent.affairs@guc.edu.eg"} />
          <p className="hint">Names or addresses, one per line. Part of an address works too.</p>
        </div>
        <div className="field">
          <label htmlFor={ids.muted}>Mute</label>
          <textarea id={ids.muted} className="input" value={muted} onChange={(event) => setMuted(event.target.value)} placeholder={"GUC Events\nnewsletter@"} />
          <p className="hint">Mail from these senders sinks to the bottom.</p>
        </div>
        <div className="card-actions">
          <button type="button" className="btn btn--secondary" onClick={() => void saveProfile()}>
            Save ranking
          </button>
          <p className="saved" role="status">
            {rankStatus}
          </p>
        </div>
      </section>

      <section className="panel-card" aria-labelledby="set-hidden">
        <h2 id="set-hidden">Hidden mail</h2>
        <div className="field">
          <label htmlFor={ids.ignored}>Never show mail from</label>
          <textarea id={ids.ignored} className="input" rows={6} value={ignored} onChange={(event) => setIgnored(event.target.value)} />
          <p className="hint">One per line. Spaces and capitals don't matter, so "OnSpot" also hides "On Spot". Hidden mail stays out of the brief, your tasks and your dates. Today shows how many emails that is.</p>
        </div>
        <label className="check" htmlFor={ids.music}>
          <input id={ids.music} type="checkbox" checked={ignoreMusic} onChange={(event) => setIgnoreMusic(event.target.checked)} />
          <span>Hide anything about music: concerts, bands, choirs, open mics</span>
        </label>
        <div className="card-actions">
          <button type="button" className="btn btn--secondary" onClick={() => void saveHidden()}>
            Save hidden mail
          </button>
          <p className="saved" role="status">
            {hideStatus}
          </p>
        </div>
      </section>

      {children}

      <section className="panel-card" aria-labelledby="set-reminders">
        <h2 id="set-reminders">Reminders</h2>
        <label className="check" htmlFor={ids.remind}>
          <input id={ids.remind} type="checkbox" checked={settings.remind} onChange={(event) => void toggleReminders(event.target.checked)} />
          <span>Remind me a day and three hours before a deadline, and an hour before an event</span>
        </label>
        <p className="copy">
          The number on SmartMail's toolbar button counts what is due in the next 24 hours. Both use the dates from the last time you opened SmartMail: it doesn't read
          mail in the background, so open it now and then.
        </p>
        <p className="saved" role="status">
          {remindStatus}
        </p>
      </section>

      {shortcut && <ShortcutSection shortcut={shortcut} />}

      <section className="panel-card" aria-labelledby="set-privacy">
        <h2 id="set-privacy">Privacy</h2>
        <p className="copy">
          SmartMail reads mail through your signed-in GUC mail tab and keeps a copy, plus any AI summaries, in this browser only, so repeat scans are fast. It never
          marks mail as read, moves or deletes it. Email text leaves this computer only if you pick a cloud AI provider.
        </p>
        <p className="copy">
          The copy is deleted when someone else signs in to GUC mail in this browser. After you clear it, SmartMail reads your mail again the next time you open it.
        </p>
        <div className="card-actions">
          <button type="button" className="btn btn--secondary btn--danger" onClick={() => void clearCache()}>
            <Trash2 size={15} aria-hidden="true" /> Clear stored mail
          </button>
          <p className="saved" role="status">
            {privacyStatus}
          </p>
        </div>
      </section>
    </div>
  );
}

function ShortcutSection({ shortcut }: { shortcut: { get(): Promise<string | null>; change(): void } }) {
  const [keys, setKeys] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void shortcut.get().then(setKeys, () => setKeys(null));
  }, [shortcut]);

  return (
    <section className="panel-card" aria-labelledby="set-shortcut">
      <h2 id="set-shortcut">Shortcut</h2>
      <p className="copy">
        {keys === undefined ? (
          "Checking..."
        ) : keys ? (
          <>
            {keys.split("+").map((key, index) => (
              <span key={key}>
                {index > 0 && " "}
                <kbd>{key}</kbd>
              </span>
            ))}{" "}
            opens SmartMail from any tab.
          </>
        ) : (
          "No shortcut is set. Pick one to open SmartMail from any tab."
        )}
      </p>
      <div className="card-actions">
        <button type="button" className="btn btn--secondary" onClick={shortcut.change}>
          Change the shortcut
        </button>
      </div>
    </section>
  );
}
