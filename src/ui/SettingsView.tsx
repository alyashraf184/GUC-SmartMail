import { Trash2 } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { parseList, type PanelSettings } from "./settings";

export function SettingsView({
  settings,
  onSave,
  onClearCache,
  shortcut,
  children
}: {
  settings: PanelSettings;
  onSave: (settings: PanelSettings) => Promise<void>;
  onClearCache: () => Promise<void>;
  /** Reads the keyboard shortcut and opens the browser's shortcut page. */
  shortcut?: { get(): Promise<string | null>; change(): void };
  /** Extra sections (the AI provider settings plug in here). */
  children?: ReactNode;
}) {
  const [courses, setCourses] = useState(settings.profile.courses.join(", "));
  const [vip, setVip] = useState(settings.profile.vipSenders.join("\n"));
  const [muted, setMuted] = useState(settings.profile.mutedSenders.join("\n"));
  const [rankStatus, setRankStatus] = useState("");
  const [privacyStatus, setPrivacyStatus] = useState("");
  const ids = { courses: useId(), vip: useId(), muted: useId() };

  const saveProfile = async () => {
    await onSave({
      ...settings,
      profile: { courses: parseList(courses), vipSenders: parseList(vip), mutedSenders: parseList(muted) }
    });
    setRankStatus("Saved. The inbox is ranked again.");
  };

  const clearCache = async () => {
    await onClearCache();
    setPrivacyStatus("Stored mail and AI summaries are gone from this browser.");
  };

  return (
    <div className="view settings">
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

      {children}

      {shortcut && <ShortcutSection shortcut={shortcut} />}

      <section className="panel-card" aria-labelledby="set-privacy">
        <h2 id="set-privacy">Privacy</h2>
        <p className="copy">
          SmartMail reads mail through your signed-in GUC mail tab and keeps a copy, plus any AI summaries, in this browser only, so repeat scans are fast. It never
          marks mail as read, moves or deletes it. Email text leaves this computer only if you pick a cloud AI provider.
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
