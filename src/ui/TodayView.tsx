import { ArrowRight, ChevronRight, EyeOff, Mail, Repeat2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { localDigest, type Brief, type EmailDigest } from "../ai/brief";

import type { DatedEntry } from "../services/comingUp";
import { isUpcoming } from "../services/deadlines";
import { describeRule, type HiddenMail, type IgnoreRule } from "../services/ignore";
import type { Mark } from "../services/marks";
import type { Conversation } from "../services/threads";
import type { Todo } from "../services/todos";
import { isNewSince, type Visit } from "../services/visit";
import type { MailChange, MailMessage, SmartMailItem } from "../types";
import { BriefCard } from "./BriefCard";
import { ComingUpCard } from "./ComingUpCard";
import { cardId, EmailCard, upcomingDates, type EmailActions } from "./EmailCard";
import { formatDue } from "./format";
import type { MailTabView } from "./hooks";
import { FirstRun, MailCheckLine, MailError, SkeletonList } from "./MailStatus";
import type { PanelSettings } from "./settings";
import type { SyncState } from "./syncState";
import { TodoCard } from "./TodoCard";
import type { AiState } from "./useAi";
import type { BriefState } from "./useBrief";

/** Emails listed before "Show all". */
const FIRST = 6;

export function TodayView({
  conversations,
  index,
  courses,
  digests,
  todos,
  dates,
  hidden,
  visit,
  now,
  settings,
  sync,
  mailTab,
  ai,
  briefState,
  brief,
  actions,
  onMark,
  onUnhide,
  onCheck,
  onStopCheck,
  onGoToMail,
  onGenerate,
  onStopBrief,
  onOpenSettings
}: {
  conversations: Conversation[];
  /** Conversations by the id of any of their emails. */
  index: Map<string, Conversation>;
  courses: Array<{ course: string; count: number }>;
  digests: Map<string, EmailDigest>;
  todos: Todo[];
  /** From `planDates`. */
  dates: { open: DatedEntry[]; comingUp: DatedEntry[] };
  hidden: Array<HiddenMail<MailMessage>>;
  visit: Visit | undefined;
  now: number;
  settings: PanelSettings;
  sync: SyncState;
  mailTab: MailTabView;
  ai: AiState;
  briefState: BriefState;
  brief: Brief | null;
  actions: EmailActions;
  onMark: (changes: Record<string, Mark | null>) => void;
  onUnhide: (rule: IgnoreRule) => void;
  onCheck: () => void;
  onStopCheck: () => void;
  onGoToMail: () => void;
  onGenerate: (items: Conversation[], since?: number) => void;
  onStopBrief: () => void;
  onOpenSettings: () => void;
}) {
  const [course, setCourse] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  /** The email a source chip points to. A new object each time, so the same chip works twice. */
  const [jump, setJump] = useState<{ threadId: string } | null>(null);

  useEffect(() => {
    if (!jump) {
      return;
    }
    // After the render that unfolds the right list.
    const timer = setTimeout(() => {
      const card = document.getElementById(cardId(jump.threadId));
      card?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      card?.querySelector<HTMLElement>(".card-main")?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [jump]);

  if (conversations.length === 0 && hidden.length === 0) {
    return (
      <div className="view">
        <MailError state={sync} onGoToMail={onGoToMail} />
        {sync.phase === "syncing" ? (
          <>
            <MailCheckLine state={sync} now={now} onCheck={onCheck} onStop={onStopCheck} />
            <SkeletonList />
          </>
        ) : (
          <FirstRun mailTab={mailTab} stopped={sync.phase === "stopped"} onCheck={onCheck} onGoToMail={onGoToMail} />
        )}
      </div>
    );
  }

  const inCourse = (item: Conversation) => !course || item.courses.includes(course);
  const shown = conversations.filter(inCourse);
  const datesInCourse = (entries: DatedEntry[]) => (course ? entries.filter(({ item }) => index.get(item.id)?.courses.includes(course)) : entries);
  const isNew = (item: Conversation) => isNewSince(item, visit);
  const importance = (item: Conversation) => (item.reasons.includes("muted sender") ? "low" : (digests.get(item.threadId) ?? localDigest(item)).importance);
  const rank = { high: 0, medium: 1, low: 2 };
  const ranked = [...shown].sort((a, b) => rank[importance(a)] - rank[importance(b)] || b.priorityScore - a.priorityScore);
  const matters = ranked.filter((item) => importance(item) !== "low");
  // Mail that was opened, isn't new and has no date ahead is already on the mail page; it folds away here.
  const isOpenBusiness = (item: Conversation) => isNew(item) || item.isRead === false || upcomingDates(item).length > 0;
  const look = matters.filter(isOpenBusiness);
  const seen = matters.filter((item) => !isOpenBusiness(item));
  const skip = ranked.filter((item) => importance(item) === "low");
  const changes = shown.filter((item) => item.change && isCurrent(item, item.change, now));

  const jumpTo = (item: Conversation) => {
    if (!inCourse(item)) {
      setCourse(null);
    }
    setOpenId(item.threadId);
    setJump({ threadId: item.threadId });
  };

  const renderSource = (id: string): ReactNode => {
    const item = index.get(id);
    return (
      item && (
        <button key={id} type="button" className="source" title={item.subject} aria-label={`Show the email "${item.subject}" from ${item.sender}`} onClick={() => jumpTo(item)}>
          <Mail size={13} aria-hidden="true" />
          <span>{item.sender}</span>
        </button>
      )
    );
  };

  const list = (items: Conversation[]) => (
    <ul className="mail-list">
      {items.map((item) => (
        <EmailCard
          key={item.threadId}
          item={item}
          digest={digests.get(item.threadId)}
          isNew={isNew(item)}
          now={now}
          expanded={openId === item.threadId}
          onToggle={() => setOpenId((current) => (current === item.threadId ? null : item.threadId))}
          actions={actions}
        />
      ))}
    </ul>
  );
  const holds = (items: Conversation[]) => jump !== null && items.some((item) => item.threadId === jump.threadId);

  return (
    <div className="view today">
      <MailCheckLine state={sync} now={now} onCheck={onCheck} onStop={onStopCheck} />
      <MailError state={sync} onGoToMail={onGoToMail} />

      <BriefCard
        conversations={conversations}
        visit={visit}
        now={now}
        settings={settings.ai}
        ai={ai}
        state={briefState}
        brief={brief}
        onGenerate={onGenerate}
        onStop={onStopBrief}
        onOpenSettings={onOpenSettings}
        renderSource={renderSource}
      />

      {courses.length > 0 && (
        <div className="course-chips" role="group" aria-label="Show one course">
          <button type="button" className="chip" aria-pressed={course === null} onClick={() => setCourse(null)}>
            Everything
          </button>
          {courses.slice(0, 6).map(({ course: code, count }) => (
            <button key={code} type="button" className="chip num" aria-pressed={course === code} onClick={() => setCourse(course === code ? null : code)}>
              {code} <span className="muted">{count}</span>
            </button>
          ))}
        </div>
      )}

      <TodoCard todos={todos.filter((todo) => inCourse(todo.item))} now={now} onMark={onMark} renderSource={renderSource} />

      <ComingUpCard entries={datesInCourse(dates.comingUp)} calendar={datesInCourse(dates.open)} now={now} onMark={onMark} renderSource={renderSource} />

      {changes.length > 0 && (
        <section className="brief-card" aria-labelledby="changes-title">
          <h2 id="changes-title" className="brief-card-title">
            <Repeat2 size={17} aria-hidden="true" /> Changed
            <span className="count num">{changes.length}</span>
          </h2>
          <ul className="changes">
            {changes.map((item) => (
              <ChangeRow key={item.threadId} item={item} change={item.change!} source={renderSource(item.id)} />
            ))}
          </ul>
        </section>
      )}

      <section className="group" aria-labelledby="look-title">
        <h2 className="brief-section-title" id="look-title">
          Worth a look {look.length > 0 && <span className="count num">{look.length}</span>}
        </h2>
        {look.length > 0 ? <LongList items={look} forceAll={holds(look.slice(FIRST))} render={list} /> : <p className="copy">Nothing new to look at{course ? ` for ${course}` : ""}.</p>}
      </section>

      {seen.length > 0 && (
        <Fold title="Already read" count={seen.length} reveal={holds(seen) ? jump : null}>
          {list(seen)}
        </Fold>
      )}
      {skip.length > 0 && (
        <Fold title="You can skip" count={skip.length} reveal={holds(skip) ? jump : null}>
          {list(skip)}
        </Fold>
      )}
      {hidden.length > 0 && !course && (
        <Fold title="Hidden by your rules" count={hidden.length} reveal={null}>
          <HiddenList hidden={hidden} onUnhide={onUnhide} />
        </Fold>
      )}
    </div>
  );
}

/** A change matters until its new date passes. Without a date, for three days. */
function isCurrent(item: SmartMailItem, change: MailChange, now: number) {
  return change.next ? isUpcoming(change.next, now) : now - Date.parse(item.receivedAt) < 3 * 24 * 36e5;
}

const changeLabels: Record<MailChange["kind"], string> = { postponed: "Postponed", moved: "Moved", extended: "Extended", cancelled: "Cancelled" };

function ChangeRow({ item, change, source }: { item: Conversation; change: MailChange; source: ReactNode }) {
  return (
    <li className="change">
      <p className="change-title" dir="auto">
        <span className={`change-kind ${change.kind}`}>{changeLabels[change.kind]}</span> {item.subject}
      </p>
      {change.previous && change.next ? (
        <p className="change-dates num">
          <s>{formatDue(change.previous)}</s>
          <ArrowRight size={14} aria-label="to" />
          <strong>{formatDue(change.next)}</strong>
        </p>
      ) : (
        <p className="copy" dir="auto">
          {change.sentence}
        </p>
      )}
      <div className="sources">{source}</div>
    </li>
  );
}

function LongList({ items, forceAll, render }: { items: Conversation[]; forceAll: boolean; render: (items: Conversation[]) => ReactNode }) {
  const [all, setAll] = useState(false);
  const everything = all || forceAll || items.length <= FIRST + 1;
  return (
    <>
      {render(everything ? items : items.slice(0, FIRST))}
      {!everything && (
        <button type="button" className="btn btn--quiet btn--block" onClick={() => setAll(true)}>
          Show all {items.length}
        </button>
      )}
    </>
  );
}

function Fold({ title, count, reveal, children }: { title: string; count: number; /** Changes when something inside has to be shown. */ reveal: object | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (reveal) {
      setOpen(true);
    }
  }, [reveal]);
  return (
    <details className="fold" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <ChevronRight size={16} className="chev" aria-hidden="true" />
        {title} <span className="count num">{count}</span>
      </summary>
      {open && children}
    </details>
  );
}

function HiddenList({ hidden, onUnhide }: { hidden: Array<HiddenMail<MailMessage>>; onUnhide: (rule: IgnoreRule) => void }) {
  const groups = new Map<string, { rule: IgnoreRule; subjects: string[] }>();
  hidden.forEach(({ message, rule }) => {
    const reason = describeRule(rule);
    const group = groups.get(reason) ?? { rule, subjects: [] };
    group.subjects.push(message.subject);
    groups.set(reason, group);
  });
  return (
    <ul className="hidden-list">
      {[...groups].map(([reason, { rule, subjects }]) => (
        <li key={reason}>
          <div className="hidden-head">
            <EyeOff size={14} aria-hidden="true" />
            <span>
              {subjects.length} {reason}
            </span>
            <button type="button" className="link" onClick={() => onUnhide(rule)}>
              {rule.kind === "music" ? "Stop hiding music" : "Show this sender"}
            </button>
          </div>
          <p className="fine" dir="auto">
            {subjects.slice(0, 4).join(" · ")}
            {subjects.length > 4 ? ` · and ${subjects.length - 4} more` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
