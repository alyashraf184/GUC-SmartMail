import { ArrowLeft, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { parseList, type PanelSettings } from "./settings";

export function SettingsView({
  settings,
  onSave,
  onClearCache,
  onBack,
  children
}: {
  settings: PanelSettings;
  onSave: (settings: PanelSettings) => Promise<void>;
  onClearCache: () => Promise<void>;
  onBack: () => void;
  /** Extra sections (the AI provider settings plug in here). */
  children?: ReactNode;
}) {
  const [courses, setCourses] = useState(settings.profile.courses.join(", "));
  const [vip, setVip] = useState(settings.profile.vipSenders.join("\n"));
  const [muted, setMuted] = useState(settings.profile.mutedSenders.join("\n"));
  const [status, setStatus] = useState("");

  const saveProfile = async () => {
    await onSave({
      ...settings,
      profile: { courses: parseList(courses), vipSenders: parseList(vip), mutedSenders: parseList(muted) }
    });
    setStatus("Saved. Rankings updated.");
  };

  const clearCache = async () => {
    await onClearCache();
    setStatus("Cleared stored mail and AI summaries from this browser.");
  };

  return (
    <div className="view settings-view">
      <button type="button" className="link-button back" onClick={onBack}>
        <ArrowLeft size={14} /> Back
      </button>

      <section className="settings-section">
        <h2>Ranking</h2>
        <label className="field">
          <span>Your courses</span>
          <input value={courses} onChange={(event) => setCourses(event.target.value)} placeholder="CSEN 704, DMET 502" />
          <span className="hint">Emails about these courses rank higher. Separate with commas.</span>
        </label>
        <label className="field">
          <span>Always prioritize</span>
          <textarea value={vip} onChange={(event) => setVip(event.target.value)} placeholder={"Dr. Mona Hamdy\nstudent.affairs@guc.edu.eg"} />
          <span className="hint">Names or addresses, one per line. Part of an address works too.</span>
        </label>
        <label className="field">
          <span>Mute</span>
          <textarea value={muted} onChange={(event) => setMuted(event.target.value)} placeholder={"GUC Events\nnewsletter@"} />
          <span className="hint">These senders sink to the bottom.</span>
        </label>
        <div className="settings-actions">
          <button type="button" className="primary-button" onClick={() => void saveProfile()}>
            Save
          </button>
        </div>
      </section>

      {children}

      <section className="settings-section">
        <h2>Privacy</h2>
        <p className="settings-copy">
          SmartMail reads mail through your signed-in GUC mail tab and keeps a copy, plus any AI summaries, only in this browser so repeat scans are fast. It
          never marks mail as read, moves or deletes it. Email text leaves this computer only if you pick a cloud AI provider.
        </p>
        <div className="settings-actions">
          <button type="button" className="secondary-button stop-button" onClick={() => void clearCache()}>
            <Trash2 size={14} /> Clear stored mail
          </button>
        </div>
      </section>

      {status && (
        <p className="banner info" role="status">
          {status}
        </p>
      )}
    </div>
  );
}
