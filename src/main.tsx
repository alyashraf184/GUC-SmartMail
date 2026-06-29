import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Archive,
  Bell,
  BookOpen,
  ChevronDown,
  Clock3,
  Download,
  GraduationCap,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  MoreHorizontal,
  Music,
  RefreshCw,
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
  { id: "all", label: "All", icon: <Sparkles size={15} /> },
  { id: "academics", label: "Academics", icon: <GraduationCap size={15} /> },
  { id: "extracurriculars", label: "Activities", icon: <Music size={15} /> },
  { id: "languageCenters", label: "Centers", icon: <BookOpen size={15} /> },
  { id: "internships", label: "Internships", icon: <Inbox size={15} /> },
  { id: "other", label: "Other", icon: <Archive size={15} /> }
];

function App() {
  const isEmbeddedPanel = window.location.pathname.endsWith("/panel.html") || window.location.search.includes("surface=extension");
  const darkParam = new URLSearchParams(window.location.search).get("dark");
  const startsDark = darkParam === "1" || (isEmbeddedPanel && darkParam !== "0");
  const [darkMode, setDarkMode] = useState(startsDark);

  useEffect(() => {
    if (!isEmbeddedPanel) {
      return;
    }

    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "GUC_SMARTMAIL_DARK_MODE") {
        setDarkMode(Boolean(event.data.enabled));
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isEmbeddedPanel]);

  useEffect(() => {
    document.documentElement.classList.toggle("smartmail-dark", darkMode);
  }, [darkMode]);

  return isEmbeddedPanel ? <SmartMailAssistant darkMode={darkMode} embedded initialMessages={[]} /> : <PreviewWorkspace darkMode={darkMode} />;
}

function PreviewWorkspace({ darkMode }: { darkMode: boolean }) {
  const [messages, setMessages] = useState<MailMessage[]>(mockMessages);
  const analyzed = useMemo(() => analyzeMessages(messages), [messages]);
  const [selectedId, setSelectedId] = useState(mockMessages[0]?.id ?? "");
  const selectedMail = analyzed.find((message) => message.id === selectedId) ?? analyzed[0];

  return (
    <main className={darkMode ? "workspace-preview dark" : "workspace-preview"}>
      <MailPreview messages={analyzed} selectedMail={selectedMail} onSelect={setSelectedId} />
      <SmartMailAssistant darkMode={darkMode} initialMessages={messages} initialSelectedId={selectedId} onMessagesChange={setMessages} embedded={false} />
    </main>
  );
}

function SmartMailAssistant({
  embedded,
  darkMode = false,
  initialMessages = mockMessages,
  initialSelectedId,
  onMessagesChange
}: {
  embedded: boolean;
  darkMode?: boolean;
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
  const scanTimeoutRef = useRef<number | undefined>(undefined);
  const scanRunRef = useRef(0);
  const ignoreScanResultsRef = useRef(false);

  const analyzed = useMemo(() => analyzeMessages(messages), [messages]);
  const selectedMail = useMemo(
    () => analyzed.find((message) => message.id === selectedId) ?? analyzed[0],
    [analyzed, selectedId]
  );
  const filtered = useMemo(
    () => (activeCategory === "all" ? analyzed : analyzed.filter((message) => message.category === activeCategory)),
    [activeCategory, analyzed]
  );
  const metrics = useMemo(
    () => ({
      academics: count(analyzed, "academics"),
      internships: count(analyzed, "internships"),
      other: count(analyzed, "other")
    }),
    [analyzed]
  );

  async function loadInbox() {
    const runId = scanRunRef.current + 1;
    scanRunRef.current = runId;
    ignoreScanResultsRef.current = false;
    setIsLoading(true);
    setNotice(embedded ? "Scanning mailbox..." : "Connecting...");
    clearScanTimeout();

    try {
      const inbox = (await fetchRecentMessages(windowSize))
        .map(normalizeMessageFields)
        .filter((message) => !isDraftMessage(message));
      if (scanRunRef.current !== runId || ignoreScanResultsRef.current) {
        return;
      }
      setMessages(inbox);
      onMessagesChange?.(inbox);
      setSelectedId(inbox[0]?.id ?? "");
      setNotice(`${inbox.length} mailbox messages`);
      setIsLoading(false);
    } catch (error) {
      if (embedded) {
        if (scanRunRef.current !== runId || ignoreScanResultsRef.current) {
          return;
        }
        setNotice("Graph unavailable; scanning rendered rows...");
        window.parent.postMessage({ type: "GUC_SMARTMAIL_REQUEST_SCAN", limit: windowSize === "all" ? 100 : windowSize }, "*");
        scanTimeoutRef.current = window.setTimeout(() => {
          if (scanRunRef.current !== runId || ignoreScanResultsRef.current) {
            return;
          }
          setIsLoading(false);
          setNotice("Rendered scan timed out. Showing any completed results; click Analyze to retry.");
        }, 90000);
        window.setTimeout(() => {
          if (scanRunRef.current !== runId || ignoreScanResultsRef.current) {
            return;
          }
          setNotice((current) =>
            current.includes("Reading") || current.includes("opening") || current.includes("Scanning")
              ? "Still scanning rendered rows..."
              : current
          );
        }, 15000);
        return;
      }
      if (scanRunRef.current !== runId || ignoreScanResultsRef.current) {
        return;
      }
      setMessages(mockMessages);
      onMessagesChange?.(mockMessages);
      setSelectedId(mockMessages[0]?.id ?? "");
      setNotice(error instanceof Error ? "Sample inbox" : "Offline sample");
    } finally {
      if (!embedded && scanRunRef.current === runId && !ignoreScanResultsRef.current) {
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  useEffect(() => {
    if (initialSelectedId !== undefined) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);

  useEffect(() => () => clearScanTimeout(), []);

  useEffect(() => {
    function handleVisibleMail(event: MessageEvent) {
      if (!embedded) {
        return;
      }

      if (event.data?.type === "GUC_SMARTMAIL_SCAN_PROGRESS") {
        if (ignoreScanResultsRef.current) {
          return;
        }
        setNotice(String(event.data.message ?? "Reading email bodies..."));
        setIsLoading(true);
        return;
      }

      if (event.data?.type === "GUC_SMARTMAIL_SCAN_STOPPED") {
        clearScanTimeout();
        ignoreScanResultsRef.current = true;
        setNotice(String(event.data.message ?? "Analysis stopped"));
        setIsLoading(false);
        return;
      }

      if (event.data?.type === "GUC_SMARTMAIL_SCAN_FAILED") {
        if (ignoreScanResultsRef.current) {
          return;
        }
        clearScanTimeout();
        setNotice(String(event.data.message ?? "Rendered mailbox scan failed"));
        setIsLoading(false);
        return;
      }

      if (event.data?.type !== "GUC_SMARTMAIL_VISIBLE_MAIL") {
        return;
      }

      if (ignoreScanResultsRef.current) {
        return;
      }
      clearScanTimeout();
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

  const selectMessage = useCallback((message: SmartMailItem) => {
    setSelectedId(message.id);
  }, []);

  function clearScanTimeout() {
    if (scanTimeoutRef.current !== undefined) {
      window.clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = undefined;
    }
  }

  function stopAnalysis() {
    scanRunRef.current += 1;
    ignoreScanResultsRef.current = true;
    clearScanTimeout();
    setIsLoading(false);
    setNotice("Analysis stopped");
    if (embedded) {
      window.parent.postMessage({ type: "GUC_SMARTMAIL_STOP_SCAN" }, "*");
    }
  }

  function loadSampleInbox() {
    setMessages(mockMessages);
    onMessagesChange?.(mockMessages);
    setSelectedId(mockMessages[0]?.id ?? "");
    setNotice("Sample inbox");
  }

  function exportSamples() {
    if (messages.length === 0) {
      setNotice("No scanned messages to export");
      return;
    }

    const exportedAt = new Date().toISOString();
    const samples = analyzed.map((message) => ({
      id: message.id,
      sender: message.sender,
      senderAddress: message.senderAddress,
      subject: message.subject,
      receivedAt: message.receivedAt,
      preview: message.preview,
      body: message.body ?? "",
      detected: {
        category: message.category,
        importanceScore: message.importanceScore,
        urgencyScore: message.urgencyScore,
        senderRole: message.senderRole,
        summary: message.summary,
        actionItems: message.actionItems,
        deadlines: message.deadlines,
        courses: message.courses,
        reasons: message.reasons
      },
      calibration: {
        expectedCategory: "",
        expectedImportance: "",
        notes: ""
      }
    }));

    const payload = {
      exportedAt,
      source: embedded ? "guc-smartmail-extension" : "guc-smartmail-preview",
      count: samples.length,
      note: "Review and redact this local export before sharing it.",
      samples
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `guc-smartmail-samples-${exportedAt.slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${samples.length} samples`);
  }

  return (
      <aside className={`${embedded ? "assistant-panel embedded" : "assistant-panel"}${darkMode ? " dark" : ""}`} aria-label="GUC SmartMail assistant">
        <header className="assistant-header">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={18} />
          </div>
          <div>
            <p>GUC SmartMail</p>
            <h1>Today&apos;s signal</h1>
          </div>
          <button className="icon-button ghost" type="button" onClick={loadInbox} disabled={isLoading} title="Refresh analysis">
            {isLoading ? <Loader2 size={16} className="spin" /> : <RefreshCw size={18} />}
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
            {isLoading ? "Scanning" : "Analyze"}
          </button>
          {isLoading ? (
            <button className="secondary-button stop-button" type="button" onClick={stopAnalysis} title="Stop analyzing">
              <Square size={15} />
              Stop
            </button>
          ) : (
            <button className="secondary-button" type="button" onClick={exportSamples} disabled={messages.length === 0} title="Download scanned samples">
              <Download size={16} />
              Export
            </button>
          )}
        </section>

        <div className="status-strip" role="status" aria-live="polite">
          <span className={isLoading ? "pulse-dot loading" : "pulse-dot"} />
          <span>{notice}</span>
          {!isLoading && <strong>{analyzed.length}</strong>}
        </div>

        <section className={isLoading ? "scoreboard loading" : "scoreboard"} aria-label="Inbox summary">
          <Metric isLoading={isLoading} label="Academics" value={metrics.academics} tone="danger" />
          <Metric isLoading={isLoading} label="Internships" value={metrics.internships} tone="action" />
          <Metric isLoading={isLoading} label="Other" value={metrics.other} tone="muted" />
        </section>

        <nav className="category-rail" aria-label="Mail categories">
          {categories.map((category) => (
            <button
              aria-pressed={activeCategory === category.id}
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
          {isLoading && filtered.length === 0 ? (
            <ScanningState />
          ) : filtered.length > 0 ? (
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
            <EmptyState embedded={embedded} onUseSamples={embedded ? loadSampleInbox : undefined} />
          )}
        </section>
      </aside>
  );
}

function ScanningState() {
  return (
    <div className="scanning-state" aria-live="polite">
      {[0, 1, 2].map((item) => (
        <div className="skeleton-card" key={item}>
          <span className="skeleton-pill" />
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
          <span className="skeleton-line muted" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ embedded, onUseSamples }: { embedded: boolean; onUseSamples?: () => void }) {
  return (
    <div className="empty-state">
      <Sparkles size={20} />
      <h2>{embedded ? "No live mail scanned yet" : "No messages found"}</h2>
      <p>
        {embedded
          ? "Press Analyze to scan the full mailbox with Graph. If Graph is not configured, only rendered rows can be scanned."
          : "Try a broader category or refresh the sample inbox."}
      </p>
      {onUseSamples && (
        <button className="secondary-button" type="button" onClick={onUseSamples}>
          Show sample inbox
        </button>
      )}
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
        <button className="app-launcher" type="button" title="Preview only" disabled>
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
        <button type="button" disabled title="Preview only">
          <Send size={16} />
          New
        </button>
        <button type="button" disabled title="Preview only">
          <Trash2 size={16} />
          Delete
        </button>
        <button type="button" disabled title="Preview only">
          <Archive size={16} />
          Archive
        </button>
        <button type="button" disabled title="Preview only">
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
            <button type="button" disabled title="Preview only">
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

const SmartMailCard = React.memo(function SmartMailCard({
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
  const signalTags = [...message.courses, ...message.reasons.filter(isUsefulReason)].slice(0, 4);
  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <article
      aria-label={`Select message: ${message.subject} from ${message.sender}`}
      aria-pressed={isSelected}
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
}, areSmartMailCardsEqual);

function areSmartMailCardsEqual(previous: SmartMailCardProps, next: SmartMailCardProps) {
  return previous.message === next.message && previous.isSelected === next.isSelected && previous.index === next.index;
}

type SmartMailCardProps = {
  message: SmartMailItem;
  isSelected: boolean;
  onSelect: () => void;
  index: number;
};

function isUsefulReason(reason: string) {
  return !/\b(marketing|bulk sender|bulk announcement|career announcement|unknown sender|official sender|informational schedule)\b/i.test(reason);
}

function Metric({ isLoading, label, value, tone }: { isLoading?: boolean; label: string; value: number; tone: "danger" | "action" | "muted" }) {
  return (
    <div className={`metric ${tone}`}>
      <span>{label}</span>
      <strong>{isLoading ? "-" : value}</strong>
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
  const openedRows = Number((diagnostics as { openedRows?: unknown }).openedRows);
  const timedOut = Boolean((diagnostics as { timedOut?: unknown }).timedOut);

  if (strategy === "deep-rendered-scan") {
    if (timedOut) {
      return Number.isFinite(openedRows) ? `Stopped at ${count} mails, ${openedRows} bodies read` : `Stopped at ${count} mails`;
    }
    return Number.isFinite(openedRows) ? `${count} mails, ${openedRows} bodies read` : `${count} mails deeply scanned`;
  }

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

    const normalized = normalizeMessageFields({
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

    if (!isDraftMessage(normalized)) {
      messages.push(normalized);
    }
  });

  return messages;
}

function normalizeMessageFields(message: MailMessage): MailMessage {
  const combined = `${message.sender} ${message.subject} ${message.preview}`;
  const headerMatch = combined.match(/\bFrom\s+(.{2,120}?),\s*Subject\s+(.{4,180}?)(?:\s+(?:To|Cc|Sent|Received|This message|However|Course Name|Dear|Kindly|Please)\b|$)/i);

  if (!headerMatch) {
    return {
      ...message,
      sender: cleanSender(message.sender),
      subject: cleanSubject(message.subject)
    };
  }

  return {
    ...message,
    sender: cleanSender(headerMatch[1]),
    subject: cleanSubject(headerMatch[2])
  };
}

function cleanSender(value: string) {
  return value
    .replace(/^\s*From\s+/i, "")
    .replace(/,\s*Subject\b.*$/i, "")
    .replace(/<[^>]+>/g, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim() || "GUC Mail";
}

function cleanSubject(value: string) {
  return value
    .replace(/^\s*Subject\s+/i, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .replace(/\b(To|Cc|Sent):\s.*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || "Visible mail item";
}

function isDraftMessage(message: MailMessage) {
  return /^\s*\[?draft\]?/i.test(message.sender) || /^\s*\[?draft\]?/i.test(message.subject) || /^\s*\[?draft\]?/i.test(message.preview);
}

function parseAnalysisWindow(value: string): AnalysisWindow {
  return value === "all" ? "all" : (Number(value) as AnalysisWindow);
}

createRoot(document.getElementById("root")!).render(<App />);
