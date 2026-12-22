import { ArrowLeft, CalendarClock, Inbox, LogIn, Moon, PanelRightClose, Settings as SettingsIcon, Sparkles, Sun } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { analyzeMessages } from "../services/analyzer";
import type { SmartMailItem } from "../types";
import { AiSettingsSection } from "./AiSettingsSection";
import { BriefView } from "./BriefView";
import { collectDatedEntries } from "./deadlineList";
import { DeadlinesView } from "./DeadlinesView";
import type { PanelEnv } from "./env";
import { useMailTab, useNow, useSettings, type MailTabView } from "./hooks";
import { InboxView } from "./InboxView";
import { SettingsView } from "./SettingsView";
import { senderPreference, withSenderPreference, type PanelSettings } from "./settings";
import { splitIgnored } from "../services/ignore";
import { useTheme } from "./theme";
import { useBrief } from "./useBrief";
import { useMailSync } from "./useMailSync";
import { useMarks } from "./useMarks";

type TabId = "inbox" | "deadlines" | "brief";
type ViewId = TabId | "settings";

const tabs: Array<{ id: TabId; label: string; icon: typeof Inbox }> = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "deadlines", label: "Deadlines", icon: CalendarClock },
  { id: "brief", label: "Brief", icon: Sparkles }
];

export function App({ env, onClose }: { env: PanelEnv; /** Hides the dock, when the panel runs inside GUC mail. */ onClose?: () => void }) {
  const { settings, saveSettings } = useSettings(env);
  if (!settings) {
    return <div className="panel" aria-busy="true" />;
  }
  return <Panel env={env} settings={settings} saveSettings={saveSettings} onClose={onClose} />;
}

function Panel({
  env,
  settings,
  saveSettings,
  onClose
}: {
  env: PanelEnv;
  settings: PanelSettings;
  saveSettings: (settings: PanelSettings) => Promise<void>;
  onClose?: () => void;
}) {
  const now = useNow();
  const { mailTab, refreshMailTab } = useMailTab(env);
  const [view, setView] = useState<ViewId>("inbox");
  const [lastTab, setLastTab] = useState<TabId>("inbox");
  const aiBrief = useBrief(env, settings.ai);
  const { marks, mark, forget: forgetMarks } = useMarks(env);
  const forgetScreen = () => {
    aiBrief.forget();
    forgetMarks();
  };
  const { state, sync, stop, clear } = useMailSync(env, settings.scanLimit, mailTab.status === "connected", forgetScreen);

  const clearStored = async () => {
    await clear();
    forgetScreen();
  };

  // Re-rank at most hourly so deadline risk keeps up with the clock without constant work.
  const hour = Math.floor(now / 36e5);
  // Ignored senders and music mail never reach the inbox, the deadlines or the brief.
  const { shown, hidden } = useMemo(() => splitIgnored(state.messages, settings.profile), [state.messages, settings.profile]);
  const items = useMemo(() => analyzeMessages(shown, { profile: settings.profile }), [shown, settings.profile, hour]);
  const upcomingCount = useMemo(() => collectDatedEntries(items, now).reduce((sum, group) => sum + group.entries.length, 0), [items, now]);

  const goToMail = async () => {
    await env.openMailTab(mailTab.status === "connected" || mailTab.status === "signedOut" ? mailTab.tabId : undefined);
    await refreshMailTab();
  };

  const open = (item: SmartMailItem) => {
    if (item.webLink) {
      void env.openUrl(item.webLink);
    }
  };

  const showTab = (id: TabId) => {
    setView(id);
    setLastTab(id);
  };

  const counts: Record<TabId, number | undefined> = { inbox: items.length || undefined, deadlines: upcomingCount || undefined, brief: undefined };
  const tabIndex = tabs.findIndex((tab) => tab.id === lastTab);
  const inSettings = view === "settings";
  const busy = state.phase === "syncing" ? state.progress : undefined;
  const progress = busy?.phase === "bodies" && busy.total > 0 ? busy.done / busy.total : undefined;

  return (
    <div className="panel">
      <header className="bar">
        <div className="bar-top">
          {inSettings ? (
            <button type="button" className="icon-btn" aria-label="Back to SmartMail" title="Back" onClick={() => setView(lastTab)}>
              <ArrowLeft size={18} />
            </button>
          ) : (
            <span className="mark" aria-hidden="true" />
          )}
          <h1 className="brand">{inSettings ? "Settings" : "SmartMail"}</h1>
          <ConnectionPill mailTab={mailTab} onGoToMail={() => void goToMail()} />
          <ThemeSwitch saveTheme={env.saveTheme} />
          <button
            type="button"
            className="icon-btn"
            aria-label="Settings"
            aria-pressed={inSettings}
            title="Settings"
            onClick={() => setView(inSettings ? lastTab : "settings")}
          >
            <SettingsIcon size={18} />
          </button>
          {onClose && (
            <button type="button" className="icon-btn" aria-label="Hide SmartMail" title="Hide SmartMail (Alt+Shift+M)" onClick={onClose}>
              <PanelRightClose size={18} />
            </button>
          )}
        </div>

        {!inSettings && (
          <div
            className="tabs"
            role="tablist"
            aria-label="SmartMail views"
            style={{ "--tab": tabIndex } as CSSProperties}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) {
                return;
              }
              const next = tabs[(tabIndex + step + tabs.length) % tabs.length]!.id;
              showTab(next);
              document.getElementById(`tab-${next}`)?.focus();
            }}
          >
            <span className="tab-ind" aria-hidden="true" />
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`tab-${id}`}
                aria-selected={view === id}
                aria-controls="view"
                tabIndex={view === id ? 0 : -1}
                className="tab"
                onClick={() => showTab(id)}
              >
                <Icon size={15} aria-hidden="true" />
                {label}
                {counts[id] !== undefined && <span className="tab-count num">{counts[id]}</span>}
              </button>
            ))}
          </div>
        )}

        {busy && (
          <div
            className={progress === undefined ? "progress indeterminate" : "progress"}
            role="progressbar"
            aria-label="Scanning mail"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress === undefined ? undefined : Math.round(progress * 100)}
            style={{ "--p": progress ?? 0 } as CSSProperties}
          />
        )}
      </header>

      <main className="body" id="view" role={inSettings ? undefined : "tabpanel"} aria-labelledby={inSettings ? undefined : `tab-${view}`} key={view}>
        {view === "inbox" && (
          <InboxView
            items={items}
            hiddenCount={hidden.length}
            onOpenHidden={() => setView("settings")}
            state={state}
            mailTab={mailTab}
            scanLimit={settings.scanLimit}
            now={now}
            onScanLimitChange={(scanLimit) => void saveSettings({ ...settings, scanLimit })}
            onScan={() => void sync()}
            onStop={stop}
            onOpen={open}
            onGoToMail={() => void goToMail()}
            getSenderPreference={(item) => senderPreference(settings.profile, item)}
            onSenderPreference={(item, preference) => void saveSettings({ ...settings, profile: withSenderPreference(settings.profile, item, preference) })}
          />
        )}
        {view === "deadlines" && <DeadlinesView items={items} now={now} onOpen={open} onGoToInbox={() => showTab("inbox")} />}
        {view === "brief" && (
          <BriefView
            items={items}
            now={now}
            ai={settings.ai}
            providerLabel={aiBrief.provider?.label}
            availability={aiBrief.availability}
            state={aiBrief.state}
            brief={aiBrief.brief}
            marks={marks}
            onMark={mark}
            onGenerate={(count) => void aiBrief.generate(items, count)}
            onStop={aiBrief.stop}
            onOpen={open}
            onOpenSettings={() => setView("settings")}
            onGoToInbox={() => showTab("inbox")}
          />
        )}
        {view === "settings" && (
          <SettingsView settings={settings} onSave={saveSettings} onClearCache={clearStored} shortcut={env.shortcut}>
            <AiSettingsSection env={env} settings={settings} onSave={saveSettings} />
          </SettingsView>
        )}
      </main>
    </div>
  );
}

function ThemeSwitch({ saveTheme }: { saveTheme: PanelEnv["saveTheme"] }) {
  const { theme, toggle } = useTheme(saveTheme);
  const dark = theme === "dark";
  return (
    <button
      type="button"
      role="switch"
      className="theme-switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
    >
      <span className="theme-switch-knob" aria-hidden="true">
        {dark ? <Moon size={13} strokeWidth={2.4} /> : <Sun size={13} strokeWidth={2.4} />}
      </span>
      <Sun size={13} className="theme-switch-icon theme-switch-icon--sun" aria-hidden="true" />
      <Moon size={13} className="theme-switch-icon theme-switch-icon--moon" aria-hidden="true" />
    </button>
  );
}

function ConnectionPill({ mailTab, onGoToMail }: { mailTab: MailTabView; onGoToMail: () => void }) {
  if (mailTab.status === "checking") {
    return <span className="conn" aria-live="polite" />;
  }
  if (mailTab.status === "connected") {
    return (
      <span className="conn ok" title="Reading through your signed-in GUC mail tab">
        <span className="conn-dot" aria-hidden="true" />
        GUC mail
      </span>
    );
  }
  return (
    <button type="button" className="conn warn" onClick={onGoToMail}>
      <LogIn size={14} aria-hidden="true" />
      {mailTab.status === "signedOut" ? "Sign in" : "Open mail"}
    </button>
  );
}
