import { ArrowLeft, CalendarClock, LogIn, MessageCircleQuestion, Moon, PanelRightClose, Settings as SettingsIcon, Sparkles, Sun, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { selectLatest } from "../ai/brief";
import { analyzeMessages } from "../services/analyzer";
import { splitIgnored, withoutRule } from "../services/ignore";
import { dateKey } from "../services/marks";
import { planReminders } from "../services/reminders";
import { groupThreads, indexThreads } from "../services/threads";
import { buildTodos } from "../services/todos";
import type { SmartMailItem } from "../types";
import { countCourses } from "../services/courses";
import { AiSettingsSection } from "./AiSettingsSection";
import { AskView } from "./AskView";
import { DEFAULT_BRIEF_SIZE, newConversations } from "./BriefCard";
import { collectDatedEntries } from "./deadlineList";
import { DatesView } from "./DatesView";
import type { EmailActions } from "./EmailCard";
import type { PanelEnv } from "./env";
import { useMailTab, useNow, useSettings, type MailTabView } from "./hooks";
import { SettingsView } from "./SettingsView";
import { ASK_LIMIT, senderPreference, withHiddenSender, withSenderPreference, writesByItself, type PanelSettings } from "./settings";
import { useTheme } from "./theme";
import { TodayView } from "./TodayView";
import { useAi } from "./useAi";
import { useAsk } from "./useAsk";
import { useBrief, useDigests } from "./useBrief";
import { useMailSync } from "./useMailSync";
import { useMarks } from "./useMarks";
import { usePresence } from "./usePresence";
import { useVisit } from "./useVisit";

type TabId = "today" | "dates" | "ask";
type ViewId = TabId | "settings";

const tabs: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "today", label: "Today", icon: Sparkles },
  { id: "dates", label: "Dates", icon: CalendarClock },
  { id: "ask", label: "Ask", icon: MessageCircleQuestion }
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
  const [view, setView] = useState<ViewId>("today");
  const [lastTab, setLastTab] = useState<TabId>("today");
  const presence = usePresence();
  const ai = useAi(env, settings.ai);
  const aiBrief = useBrief(env, ai);
  const { marks, mark, forget: forgetMarks } = useMarks(env);
  const { visit, forget: forgetVisit } = useVisit(env, presence.present, now);
  const forgetScreen = () => {
    clearQuestions.current();
    aiBrief.forget();
    forgetMarks();
    forgetVisit();
  };
  // Questions are about conversations, which only exist further down.
  const clearQuestions = useRef(() => undefined as void);
  // Once Ask has been opened, every check also reads the older mail Ask searches. Today keeps to the newest.
  const [askOpened, setAskOpened] = useState(false);
  const limit = askOpened ? Math.max(ASK_LIMIT, settings.scanLimit) : settings.scanLimit;
  const { state, sync, stop, clear } = useMailSync(env, { limit, connected: mailTab.status === "connected", presence, onOtherMailbox: forgetScreen });

  const clearStored = async () => {
    await clear();
    forgetScreen();
  };

  // Re-rank at most hourly so deadline risk keeps up with the clock without constant work.
  const hour = Math.floor(now / 36e5);
  // Ignored senders and music mail never reach the brief, the tasks or the dates.
  const { shown, hidden: allHidden } = useMemo(() => splitIgnored(state.messages, settings.profile), [state.messages, settings.profile]);
  // Newest first, so the first ones are what Today is about.
  const recent = useMemo(() => new Set(state.messages.slice(0, settings.scanLimit).map((message) => message.id)), [state.messages, settings.scanLimit]);
  const hidden = useMemo(() => allHidden.filter(({ message }) => recent.has(message.id)), [allHidden, recent]);
  // Only removed dates change the ranking, so ticking a task doesn't read every email again.
  const removedDates = Object.keys(marks).filter((key) => key.startsWith("date|")).sort().join("\n");
  const allItems = useMemo(() => {
    const removed = new Set(removedDates.split("\n"));
    return analyzeMessages(shown, { profile: settings.profile, isDismissed: (id, deadline) => removed.has(dateKey(id, deadline)) });
  }, [shown, settings.profile, hour, removedDates]);
  const items = useMemo(() => allItems.filter((item) => recent.has(item.id)), [allItems, recent]);
  const conversations = useMemo(() => groupThreads(items), [items]);
  const allConversations = useMemo(() => (items.length === allItems.length ? conversations : groupThreads(allItems)), [items, allItems, conversations]);
  const digests = useDigests(env, ai.provider, conversations, aiBrief.brief);
  const index = useMemo(() => indexThreads(conversations), [conversations]);
  const allIndex = useMemo(() => (allConversations === conversations ? index : indexThreads(allConversations)), [allConversations, conversations, index]);
  const courses = useMemo(() => countCourses(conversations, settings.profile.courses), [conversations, settings.profile.courses]);
  const questions = useAsk(ai, allConversations, state.phase === "syncing");
  clearQuestions.current = questions.clear;
  const todos = useMemo(() => buildTodos(conversations, digests, marks, now), [conversations, digests, marks, now]);

  // With a local AI (or the student's say-so) the brief writes itself, once per mail check and only for mail it hasn't read.
  const tried = useRef<number | undefined>(undefined);
  useEffect(() => {
    const ready = typeof ai.availability === "object" && ai.availability.status === "ready";
    if (!ready || !writesByItself(settings.ai) || state.phase !== "ready" || !visit || !aiBrief.loaded || aiBrief.state.phase === "running" || tried.current === state.lastSyncedAt) {
      return;
    }
    const fresh = newConversations(conversations, visit);
    const target = fresh.length > 0 ? fresh : aiBrief.brief ? [] : selectLatest(conversations, DEFAULT_BRIEF_SIZE);
    const known = new Set(aiBrief.brief?.digests.map((digest) => digest.id));
    tried.current = state.lastSyncedAt;
    if (target.some((conversation) => !known.has(conversation.id))) {
      void aiBrief.generate(target, fresh.length > 0 ? visit.since : undefined);
    }
  }, [ai.availability, settings.ai, state, visit, aiBrief, conversations]);

  const upcoming = useMemo(() => collectDatedEntries(items, now).flatMap((group) => group.entries), [items, now]);

  // The background script watches these dates. Only after a real mail check: before that the list is just empty.
  useEffect(() => {
    if (state.origin === "live") {
      void env.reminders.save({ notify: settings.remind, reminders: planReminders(upcoming, todos) }).catch(() => undefined);
    }
  }, [env, state.origin, settings.remind, upcoming, todos]);

  const goToMail = async () => {
    await env.openMailTab(mailTab.status === "connected" || mailTab.status === "signedOut" ? mailTab.tabId : undefined);
    await refreshMailTab();
  };

  const saveProfile = (profile: PanelSettings["profile"]) => void saveSettings({ ...settings, profile });
  const actions: EmailActions = {
    ai,
    open(item: SmartMailItem) {
      if (item.webLink) {
        void env.openUrl(item.webLink);
      }
    },
    preference: (item) => senderPreference(settings.profile, item),
    prefer: (item, preference) => saveProfile(withSenderPreference(settings.profile, item, preference)),
    hideSender: (item) => saveProfile(withHiddenSender(settings.profile, item))
  };

  const showTab = (id: TabId) => {
    setView(id);
    setLastTab(id);
    if (id === "ask") {
      setAskOpened(true);
    }
  };

  const counts: Record<TabId, number | undefined> = { today: todos.filter((todo) => !todo.done).length || undefined, dates: upcoming.length || undefined, ask: undefined };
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
            style={{ "--tab": tabIndex, "--tabs": tabs.length } as CSSProperties}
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
            aria-label="Checking mail"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress === undefined ? undefined : Math.round(progress * 100)}
            style={{ "--p": progress ?? 0 } as CSSProperties}
          />
        )}
      </header>

      <main className="body" id="view" role={inSettings ? undefined : "tabpanel"} aria-labelledby={inSettings ? undefined : `tab-${view}`} key={view}>
        {view === "ask" && (
          <AskView
            entries={questions.entries}
            sync={state}
            hiddenCount={allHidden.length}
            index={allIndex}
            digests={digests}
            courses={courses.map((entry) => entry.course)}
            now={now}
            ai={ai}
            settings={settings.ai}
            actions={actions}
            onAsk={(question) => void questions.ask(question)}
            onStop={questions.stop}
            onClear={questions.clear}
            onOpenSettings={() => setView("settings")}
          />
        )}
        {view === "today" && (
          <TodayView
            conversations={conversations}
            index={index}
            courses={courses}
            digests={digests}
            todos={todos}
            hidden={hidden}
            visit={visit}
            now={now}
            settings={settings}
            sync={state}
            mailTab={mailTab}
            ai={ai}
            briefState={aiBrief.state}
            brief={aiBrief.brief}
            actions={actions}
            onMark={mark}
            onUnhide={(rule) => saveProfile(withoutRule(settings.profile, rule))}
            onCheck={() => void sync()}
            onStopCheck={stop}
            onGoToMail={() => void goToMail()}
            onGenerate={(chosen, since) => void aiBrief.generate(chosen, since)}
            onStopBrief={aiBrief.stop}
            onOpenSettings={() => setView("settings")}
          />
        )}
        {view === "dates" && <DatesView items={items} now={now} onOpen={actions.open} onMark={mark} onGoToToday={() => showTab("today")} />}
        {view === "settings" && (
          <SettingsView settings={settings} onSave={saveSettings} onClearCache={clearStored} onAllowReminders={env.reminders.allow} shortcut={env.shortcut}>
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
