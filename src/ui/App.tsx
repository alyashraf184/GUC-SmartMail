import { CalendarClock, Inbox, LogIn, Settings as SettingsIcon, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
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
import { useBrief } from "./useBrief";
import { useMailSync } from "./useMailSync";

type ViewId = "inbox" | "deadlines" | "brief" | "settings";

export function App({ env }: { env: PanelEnv }) {
  const { settings, saveSettings } = useSettings(env);
  if (!settings) {
    return <div className="panel" aria-busy="true" />;
  }
  return <Panel env={env} settings={settings} saveSettings={saveSettings} />;
}

function Panel({ env, settings, saveSettings }: { env: PanelEnv; settings: PanelSettings; saveSettings: (settings: PanelSettings) => Promise<void> }) {
  const now = useNow();
  const { mailTab, refreshMailTab } = useMailTab(env);
  const { state, sync, stop, clear } = useMailSync(env, settings.scanLimit);
  const [view, setView] = useState<ViewId>("inbox");
  const aiBrief = useBrief(env, settings.ai);

  // Re-rank at most hourly so deadline risk keeps up with the clock without constant work.
  const hour = Math.floor(now / 36e5);
  const items = useMemo(() => analyzeMessages(state.messages, { profile: settings.profile }), [state.messages, settings.profile, hour]);

  const goToMail = async () => {
    await env.openMailTab(mailTab.status === "connected" || mailTab.status === "signedOut" ? mailTab.tabId : undefined);
    await refreshMailTab();
  };

  const upcomingCount = useMemo(() => collectDatedEntries(items, now).reduce((sum, group) => sum + group.entries.length, 0), [items, now]);

  const open = (item: SmartMailItem) => {
    if (item.webLink) {
      void env.openUrl(item.webLink);
    }
  };

  return (
    <div className="panel">
      <header className="panel-header">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={17} />
        </div>
        <div className="brand-text">
          <h1>GUC SmartMail</h1>
          <ConnectionLine mailTab={mailTab} onGoToMail={goToMail} />
        </div>
        <button
          type="button"
          className={view === "settings" ? "icon-button active" : "icon-button"}
          aria-label="Settings"
          aria-pressed={view === "settings"}
          title="Settings"
          onClick={() => setView((current) => (current === "settings" ? "inbox" : "settings"))}
        >
          <SettingsIcon size={17} />
        </button>
      </header>

      <nav className="tabs" role="tablist" aria-label="SmartMail views">
        <button type="button" role="tab" aria-selected={view === "inbox"} className={view === "inbox" ? "tab active" : "tab"} onClick={() => setView("inbox")}>
          <Inbox size={14} /> Inbox
          {items.length > 0 && <span className="tab-count">{items.length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={view === "deadlines"} className={view === "deadlines" ? "tab active" : "tab"} onClick={() => setView("deadlines")}>
          <CalendarClock size={14} /> Deadlines
          {upcomingCount > 0 && <span className="tab-count">{upcomingCount}</span>}
        </button>
        <button type="button" role="tab" aria-selected={view === "brief"} className={view === "brief" ? "tab active" : "tab"} onClick={() => setView("brief")}>
          <Sparkles size={14} /> Brief
        </button>
      </nav>

      <main className="panel-body">
        {view === "inbox" && (
          <InboxView
            items={items}
            state={state}
            scanLimit={settings.scanLimit}
            now={now}
            onScanLimitChange={(scanLimit) => void saveSettings({ ...settings, scanLimit })}
            onAnalyze={() => void sync(settings.scanLimit)}
            onStop={stop}
            onOpen={open}
            onGoToMail={() => void goToMail()}
            getSenderPreference={(item) => senderPreference(settings.profile, item)}
            onSenderPreference={(item, preference) => void saveSettings({ ...settings, profile: withSenderPreference(settings.profile, item, preference) })}
          />
        )}
        {view === "deadlines" && <DeadlinesView items={items} now={now} onOpen={open} />}
        {view === "brief" && (
          <BriefView
            items={items}
            now={now}
            ai={settings.ai}
            providerLabel={aiBrief.provider?.label}
            availability={aiBrief.availability}
            state={aiBrief.state}
            brief={aiBrief.brief}
            onGenerate={(count) => void aiBrief.generate(items, count)}
            onStop={aiBrief.stop}
            onOpen={open}
            onOpenSettings={() => setView("settings")}
          />
        )}
        {view === "settings" && (
          <SettingsView settings={settings} onSave={saveSettings} onClearCache={clear} onBack={() => setView("inbox")}>
            <AiSettingsSection env={env} settings={settings} onSave={saveSettings} />
          </SettingsView>
        )}
      </main>
    </div>
  );
}

function ConnectionLine({ mailTab, onGoToMail }: { mailTab: MailTabView; onGoToMail: () => void }) {
  if (mailTab.status === "checking") {
    return <p className="connection">Looking for GUC mail...</p>;
  }
  if (mailTab.status === "connected") {
    return (
      <p className="connection ok">
        <span className="dot" aria-hidden="true" /> Connected to GUC mail
      </p>
    );
  }
  return (
    <p className="connection warn">
      <span className="dot" aria-hidden="true" />
      {mailTab.status === "signedOut" ? "Signed out of GUC mail" : "GUC mail isn't open"}
      <button type="button" className="link-button" onClick={onGoToMail}>
        <LogIn size={12} /> {mailTab.status === "signedOut" ? "Sign in" : "Open"}
      </button>
    </p>
  );
}
