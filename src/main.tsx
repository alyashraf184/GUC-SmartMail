import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertCircle,
  Archive,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  MoreHorizontal,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Tag,
  Trash2,
  UserCircle
} from "lucide-react";
import { mockMessages } from "./data/mockMail";
import { analyzeMessages } from "./services/analyzer";
import { fetchRecentMessages } from "./services/graph";
import type { AnalysisWindow, MailCategory, MailMessage, SmartMailItem } from "./types";
import "./styles.css";

const categories: Array<{ id: MailCategory | "all"; label: string; icon: React.ReactNode }> = [
  { id: "all", label: "Priority", icon: <Sparkles size={15} /> },
  { id: "urgent", label: "Urgent", icon: <AlertCircle size={15} /> },
  { id: "deadline", label: "Deadlines", icon: <CalendarClock size={15} /> },
  { id: "needsReply", label: "Reply", icon: <Reply size={15} /> },
  { id: "academic", label: "Academic", icon: <BookOpen size={15} /> },
  { id: "announcement", label: "News", icon: <Bell size={15} /> },
  { id: "lowPriority", label: "Low", icon: <Archive size={15} /> }
];

function App() {
  const isEmbeddedPanel = window.location.pathname.endsWith("/panel.html") || window.location.search.includes("surface=extension");
  return isEmbeddedPanel ? <SmartMailAssistant embedded initialMessages={[]} /> : <PreviewWorkspace />;
}

function PreviewWorkspace() {
  const [messages, setMessages] = useState<MailMessage[]>(mockMessages);
  const analyzed = useMemo(() => analyzeMessages(messages), [messages]);
  const [selectedId, setSelectedId] = useState(mockMessages[0]?.id ?? "");
  const selectedMail = analyzed.find((message) => message.id === selectedId) ?? analyzed[0];

  return (
    <main className="workspace-preview">
      <MailPreview messages={analyzed} selectedMail={selectedMail} onSelect={setSelectedId} />
      <SmartMailAssistant initialMessages={messages} initialSelectedId={selectedId} onMessagesChange={setMessages} embedded={false} />
    </main>
  );
}

function SmartMailAssistant({
  embedded,
  initialMessages = mockMessages,
  initialSelectedId,
  onMessagesChange
}: {
  embedded: boolean;
  initialMessages?: MailMessage[];
  initialSelectedId?: string;
  onMessagesChange?: (messages: MailMessage[]) => void;
}) {
  const [messages, setMessages] = useState<MailMessage[]>(initialMessages);
  const [windowSize, setWindowSize] = useState<AnalysisWindow>("all");
  const [activeCategory, setActiveCategory] = useState<MailCategory | "all">("all");
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? initialMessages[0]?.id ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [notice, setNotice] = useState(embedded ? "Waiting for GUC mail" : "Sample inbox");
  const hasAutoScanned = useRef(false);

  const analyzed = useMemo(() => analyzeMessages(messages), [messages]);
  const selectedMail = analyzed.find((message) => message.id === selectedId) ?? analyzed[0];
  const filtered =
    activeCategory === "all" ? analyzed : analyzed.filter((message) => message.category === activeCategory);
  const topActions = analyzed.flatMap((message) => message.actionItems.map((action) => ({ action, message }))).slice(0, 3);

  async function loadInbox() {
    setIsLoading(true);
    setNotice(embedded ? "Scanning mailbox..." : "Connecting...");

    try {
      const inbox = await fetchRecentMessages(windowSize);
      setMessages(inbox);
      onMessagesChange?.(inbox);
      setSelectedId(inbox[0]?.id ?? "");
      setNotice(`${inbox.length} mailbox messages`);
      setIsLoading(false);
    } catch (error) {
      if (embedded) {
        setNotice("Graph unavailable; using rendered rows only");
        window.parent.postMessage({ type: "GUC_SMARTMAIL_REQUEST_SCAN", limit: windowSize === "all" ? 250 : windowSize }, "*");
        window.setTimeout(() => {
          setIsLoading(false);
          setNotice((current) => (current.includes("rendered") ? "Rendered rows only" : current));
        }, 6000);
        return;
      }
      setMessages(mockMessages);
      onMessagesChange?.(mockMessages);
      setSelectedId(mockMessages[0]?.id ?? "");
      setNotice(error instanceof Error ? "Sample inbox" : "Offline sample");
    } finally {
      if (!embedded) {
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    if (!embedded || hasAutoScanned.current) {
      return;
    }

    hasAutoScanned.current = true;
    window.setTimeout(() => {
      void loadInbox();
    }, 650);
  }, [embedded]);

  useEffect(() => {
    function handleVisibleMail(event: MessageEvent) {
      if (!embedded || event.data?.type !== "GUC_SMARTMAIL_VISIBLE_MAIL") {
        return;
      }
      const nextMessages = normalizeIncomingMessages(event.data.messages);
      if (nextMessages.length === 0) {
        setMessages([]);
        setSelectedId("");
        setNotice("No visible mail found");
        setIsLoading(false);
        return;
      }
      setMessages(nextMessages);
      setSelectedId((current) => (nextMessages.some((message) => message.id === current) ? current : nextMessages[0].id));
      setNotice(formatScanNotice(nextMessages.length, event.data.diagnostics));
      setIsLoading(false);
    }

    window.addEventListener("message", handleVisibleMail);
    return () => window.removeEventListener("message", handleVisibleMail);
  }, [embedded]);

  function selectMessage(message: SmartMailItem) {
    setSelectedId(message.id);
  }

  return (
      <aside className={embedded ? "assistant-panel embedded" : "assistant-panel"} aria-label="GUC SmartMail assistant">
        <header className="assistant-header">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={18} />
          </div>
          <div>
            <p>GUC SmartMail</p>
            <h1>Today&apos;s signal</h1>
          </div>
          <button className="icon-button ghost" type="button" onClick={loadInbox} disabled={isLoading} title="Refresh analysis">
            {isLoading ? <Loader2 size={18} className="spin" /> : <RefreshCw size={18} />}
          </button>
        </header>

        <section className="analysis-controls" aria-label="Analysis controls">
          <label>
            <span>Scan</span>
            <select value={windowSize} onChange={(event) => setWindowSize(parseAnalysisWindow(event.target.value))}>
              <option value={25}>25 latest</option>
              <option value={50}>50 latest</option>
              <option value={100}>100 latest</option>
              <option value={250}>250 latest</option>
              <option value="all">All mailbox</option>
            </select>
          </label>
          <button className="primary-button" type="button" onClick={loadInbox} disabled={isLoading}>
            <Sparkles size={16} />
            Analyze
          </button>
        </section>

        <div className="status-strip">
          <span className={isLoading ? "pulse-dot loading" : "pulse-dot"} />
          <span>{notice}</span>
          <strong>{analyzed.length}</strong>
        </div>

        <section className="scoreboard" aria-label="Inbox summary">
          <Metric label="Critical" value={count(analyzed, "urgent") + count(analyzed, "deadline")} tone="danger" />
          <Metric label="Reply" value={count(analyzed, "needsReply")} tone="action" />
          <Metric label="Quiet" value={count(analyzed, "lowPriority") + count(analyzed, "announcement")} tone="muted" />
        </section>

        {topActions.length > 0 && (
          <section className="action-queue" aria-label="Action queue">
            <div className="section-title">
              <h2>Action queue</h2>
              <span>{topActions.length}</span>
            </div>
            {topActions.map(({ action, message }) => (
              <button className="action-row" key={`${message.id}-${action}`} type="button" onClick={() => selectMessage(message)}>
                <CheckCircle2 size={16} />
                <span>{action}</span>
              </button>
            ))}
          </section>
        )}

        <nav className="category-rail" aria-label="Mail categories">
          {categories.map((category) => (
            <button
              className={activeCategory === category.id ? "active" : ""}
              key={category.id}
              onClick={() => setActiveCategory(category.id)}
              type="button"
            >
              {category.icon}
              <span>{category.label}</span>
            </button>
          ))}
        </nav>

        <section className="focus-list" aria-label="Prioritized messages">
          {filtered.length > 0 ? (
            filtered.map((message, index) => (
              <SmartMailCard
                index={index}
                isSelected={selectedMail?.id === message.id}
                key={message.id}
                message={message}
                onSelect={() => selectMessage(message)}
              />
            ))
          ) : (
            <EmptyState embedded={embedded} />
          )}
        </section>

        {selectedMail && <InsightDrawer message={selectedMail} />}
      </aside>
  );
}

function EmptyState({ embedded }: { embedded: boolean }) {
  return (
    <div className="empty-state">
      <Sparkles size={20} />
      <h2>{embedded ? "No live mail scanned yet" : "No messages found"}</h2>
      <p>
        {embedded
          ? "Press Analyze to scan the full mailbox with Graph. If Graph is not configured, only rendered rows can be scanned."
          : "Try a broader category or refresh the sample inbox."}
      </p>
    </div>
  );
}

function MailPreview({
  messages,
  selectedMail,
  onSelect
}: {
  messages: SmartMailItem[];
  selectedMail?: SmartMailItem;
  onSelect: (id: string) => void;
}) {
  const mailList = messages.length > 0 ? messages : analyzeMessages(mockMessages);

  return (
    <section className="mail-preview" aria-label="Mail client preview">
      <div className="mail-sky">
        <button className="app-launcher" type="button" title="Apps">
          <Square size={18} />
        </button>
        <span>Mail</span>
        <div className="top-icons" aria-hidden="true">
          <Bell size={18} />
          <Settings size={18} />
          <UserCircle size={30} />
        </div>
      </div>
      <div className="command-bar">
        <div className="search-box">
          <Search size={18} />
          <span>Search Mail and People</span>
        </div>
        <button type="button">
          <Send size={16} />
          New
        </button>
        <button type="button">
          <Trash2 size={16} />
          Delete
        </button>
        <button type="button">
          <Archive size={16} />
          Archive
        </button>
        <button type="button">
          <Tag size={16} />
          Categories
        </button>
        <MoreHorizontal size={18} />
      </div>
      <div className="mail-grid">
        <nav className="folder-pane">
          <p>Favorites</p>
          <a className="active">Inbox <strong>179</strong></a>
          <a>Sent Items</a>
          <a>Drafts <strong>1</strong></a>
          <a>Deleted Items <strong>4</strong></a>
          <a>Junk E-Mail</a>
          <a>Notes</a>
        </nav>
        <section className="message-list">
          <div className="list-head">
            <h2>Inbox</h2>
            <button type="button">
              Filter
              <ChevronDown size={14} />
            </button>
          </div>
          {mailList.map((message) => (
            <button
              className={selectedMail?.id === message.id ? "preview-message selected" : "preview-message"}
              key={message.id}
              onClick={() => onSelect(message.id)}
              type="button"
            >
              <span className="preview-sender">{message.sender}</span>
              <span className="preview-subject">{message.subject}</span>
              <span className="preview-snippet">{message.preview}</span>
            </button>
          ))}
        </section>
        <article className="reading-pane">
          <h2>{selectedMail?.subject ?? "Notification System: Final Exam"}</h2>
          <div className="reader-sender">
            <UserCircle size={42} />
            <div>
              <strong>{selectedMail?.sender ?? "GUC Notification System"}</strong>
              <span>{selectedMail?.senderAddress ?? "notify@guc.edu.eg"}</span>
            </div>
          </div>
          <p>{selectedMail?.body ?? selectedMail?.preview ?? mockMessages[0].preview}</p>
          <p>
            This reading pane is a development preview of the original mail surface. The SmartMail panel is designed to sit beside it without taking over the inbox.
          </p>
        </article>
      </div>
    </section>
  );
}

function SmartMailCard({
  message,
  isSelected,
  onSelect,
  index
}: {
  message: SmartMailItem;
  isSelected: boolean;
  onSelect: () => void;
  index: number;
}) {
  const visibleActions = message.actionItems.slice(0, 2);
  const visibleDeadlines = message.deadlines.slice(0, 2);
  const signalTags = [...message.courses, ...message.reasons].slice(0, 4);
  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <article
      className={isSelected ? `smart-card ${message.category} selected` : `smart-card ${message.category}`}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      role="button"
      style={{ "--delay": `${Math.min(index * 35, 210)}ms` } as React.CSSProperties}
      tabIndex={0}
    >
      <div className="smart-card-head">
        <span className="category-pill">{labelForCategory(message.category)}</span>
        <Score value={message.importanceScore} />
      </div>
      <div className="card-sender">
        <strong>{message.sender}</strong>
        <span>{message.senderRole}</span>
      </div>
      <h2>{message.subject}</h2>
      <p className="summary-copy">{message.summary}</p>
      <div className="card-insights">
        {visibleActions.length > 0 && (
          <div className="mini-section">
            <span>Actions</span>
            <ul>
              {visibleActions.map((action) => <li key={action}>{action}</li>)}
            </ul>
          </div>
        )}
        {visibleDeadlines.length > 0 && (
          <div className="mini-section">
            <span>Deadlines</span>
            <ul>
              {visibleDeadlines.map((deadline) => (
                <li key={`${deadline.label}-${deadline.dateText}`}>{deadline.label}: {deadline.dateText}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {signalTags.length > 0 && (
        <div className="signal-tags">
          {signalTags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
      )}
      <div className="mail-meta">
        <span>
          <Clock3 size={13} />
          {formatDate(message.receivedAt)}
        </span>
        <span>
          {message.isRead ? <MailOpen size={13} /> : <Mail size={13} />}
          {message.isRead ? "Read" : "Unread"}
        </span>
      </div>
    </article>
  );
}

function InsightDrawer({ message }: { message: SmartMailItem }) {
  return (
    <section className="insight-drawer" aria-label="Selected message insight">
      <div className="section-title">
        <h2>Selected summary</h2>
        <span>{message.importanceScore}/100</span>
      </div>
      <h3>{message.subject}</h3>
      <p>{message.summary}</p>
      {message.actionItems.length > 0 && (
        <div className="drawer-block">
          <strong>Actions</strong>
          <ul>
            {message.actionItems.map((action) => <li key={action}>{action}</li>)}
          </ul>
        </div>
      )}
      <div className="reason-cloud">
        {message.courses.map((course) => <span className="course-tag" key={course}>{course}</span>)}
        {message.deadlines.map((deadline) => (
          <span className={`risk-tag ${deadline.risk}`} key={`${deadline.label}-${deadline.dateText}`}>
            {deadline.label}: {deadline.dateText}
          </span>
        ))}
        {message.reasons.length > 0 ? message.reasons.map((reason) => <span key={reason}>{reason}</span>) : <span>No strong signal</span>}
      </div>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone: "danger" | "action" | "muted" }) {
  return (
    <div className={`metric ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Score({ value }: { value: number }) {
  return (
    <span className="score" style={{ "--score": value } as React.CSSProperties}>
      {value}
    </span>
  );
}

function count(messages: SmartMailItem[], category: MailCategory) {
  return messages.filter((message) => message.category === category).length;
}

function labelForCategory(category: MailCategory) {
  return categories.find((item) => item.id === category)?.label ?? "Mail";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatScanNotice(count: number, diagnostics: unknown) {
  if (!diagnostics || typeof diagnostics !== "object") {
    return `${count} live mails`;
  }

  const scannedPages = Number((diagnostics as { scannedPages?: unknown }).scannedPages);
  const strategy = String((diagnostics as { strategy?: unknown }).strategy ?? "");

  if (strategy === "scroll-scan" && Number.isFinite(scannedPages) && scannedPages > 1) {
    return `${count} live mails scanned`;
  }

  return `${count} visible mails`;
}

function normalizeIncomingMessages(value: unknown): MailMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const messages: MailMessage[] = [];

  value.forEach((item, index) => {
    if (!item || typeof item !== "object") {
      return;
    }

    const candidate = item as Partial<MailMessage>;
    if (!candidate.subject && !candidate.preview) {
      return;
    }

    messages.push({
      id: String(candidate.id ?? `guc-visible-${index}`),
      subject: String(candidate.subject ?? "Visible mail item"),
      sender: String(candidate.sender ?? "GUC Mail"),
      senderAddress: candidate.senderAddress ? String(candidate.senderAddress) : undefined,
      receivedAt: String(candidate.receivedAt ?? new Date().toISOString()),
      preview: String(candidate.preview ?? candidate.subject ?? ""),
      body: candidate.body ? String(candidate.body) : undefined,
      isRead: Boolean(candidate.isRead),
      hasAttachments: Boolean(candidate.hasAttachments)
    });
  });

  return messages;
}

function parseAnalysisWindow(value: string): AnalysisWindow {
  return value === "all" ? "all" : (Number(value) as AnalysisWindow);
}

createRoot(document.getElementById("root")!).render(<App />);
