const SMARTMAIL_ROOT_ID = "guc-smartmail-root";
const SMARTMAIL_FRAME_ID = "guc-smartmail-frame";
const SMARTMAIL_BUTTON_ID = "guc-smartmail-toggle";
const SMARTMAIL_STYLE_ID = "guc-smartmail-layout-style";
const SMARTMAIL_ACTIVE_CLASS = "guc-smartmail-active";
const SMARTMAIL_OPEN_CLASS = "guc-smartmail-open";
const PANEL_WIDTH = 640;
const TOP_BAR_CLEARANCE = 0;
const FALLBACK_SCAN_TIMEOUT_MS = 70000;
const ROW_BODY_WAIT_MS = 650;
let isPanelOpen = true;
let mutationObserver;

function createSmartMailPanel() {
  if (document.getElementById(SMARTMAIL_ROOT_ID)) {
    return;
  }

  ensureLayoutStyle();
  isPanelOpen = true;
  document.documentElement.classList.add(SMARTMAIL_ACTIVE_CLASS, SMARTMAIL_OPEN_CLASS);

  const root = document.createElement("div");
  root.id = SMARTMAIL_ROOT_ID;
  root.style.position = "fixed";
  root.style.top = `${TOP_BAR_CLEARANCE}px`;
  root.style.right = "0";
  root.style.bottom = "0";
  root.style.zIndex = "2147483646";
  root.style.width = `${PANEL_WIDTH}px`;
  root.style.maxWidth = "100vw";
  root.style.height = `calc(100vh - ${TOP_BAR_CLEARANCE}px)`;
  root.style.boxShadow = "-18px 0 42px rgba(20, 31, 43, 0.18)";
  root.style.transition = "transform 180ms ease";

  const frame = document.createElement("iframe");
  frame.id = SMARTMAIL_FRAME_ID;
  frame.title = "GUC SmartMail";
  frame.src = chrome.runtime.getURL("panel.html?surface=extension");
  frame.style.width = "100%";
  frame.style.height = "100%";
  frame.style.border = "0";
  frame.style.background = "transparent";

  const toggle = document.createElement("button");
  toggle.id = SMARTMAIL_BUTTON_ID;
  toggle.type = "button";
  toggle.textContent = "SmartMail";
  toggle.style.position = "fixed";
  toggle.style.right = `${PANEL_WIDTH + 12}px`;
  toggle.style.bottom = "18px";
  toggle.style.zIndex = "2147483646";
  toggle.style.minHeight = "36px";
  toggle.style.padding = "0 13px";
  toggle.style.border = "0";
  toggle.style.borderRadius = "8px";
  toggle.style.color = "#fff";
  toggle.style.background = "#1e7888";
  toggle.style.boxShadow = "0 10px 24px rgba(30, 120, 136, 0.28)";
  toggle.style.font = "700 13px Inter, Segoe UI, sans-serif";
  toggle.style.cursor = "pointer";

  toggle.addEventListener("click", () => {
    isPanelOpen = !isPanelOpen;
    document.documentElement.classList.toggle(SMARTMAIL_OPEN_CLASS, isPanelOpen);
    root.style.transform = isPanelOpen ? "translateX(0)" : `translateX(${PANEL_WIDTH}px)`;
    toggle.style.right = isPanelOpen ? `${PANEL_WIDTH + 12}px` : "18px";
    toggle.textContent = isPanelOpen ? "SmartMail" : "Open SmartMail";
  });

  root.append(frame);
  document.documentElement.append(root, toggle);
}

function ensureLayoutStyle() {
  if (document.getElementById(SMARTMAIL_STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = SMARTMAIL_STYLE_ID;
  style.textContent = `
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} body {
      width: calc(100vw - ${PANEL_WIDTH}px) !important;
      max-width: calc(100vw - ${PANEL_WIDTH}px) !important;
      overflow-x: hidden !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} body > *:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}) {
      max-width: calc(100vw - ${PANEL_WIDTH}px) !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [role="main"],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} main,
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [id*="owa" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="owa" i] {
      max-width: calc(100vw - ${PANEL_WIDTH}px) !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}:not(.${SMARTMAIL_OPEN_CLASS}) body,
    html.${SMARTMAIL_ACTIVE_CLASS}:not(.${SMARTMAIL_OPEN_CLASS}) body > * {
      max-width: none !important;
    }
  `;
  document.documentElement.append(style);
}

function removeSmartMailPanel() {
  document.getElementById(SMARTMAIL_ROOT_ID)?.remove();
  document.getElementById(SMARTMAIL_BUTTON_ID)?.remove();
  document.documentElement.classList.remove(SMARTMAIL_ACTIVE_CLASS, SMARTMAIL_OPEN_CLASS);
}

function postScanProgress(message) {
  const frame = document.getElementById(SMARTMAIL_FRAME_ID);
  if (!(frame instanceof HTMLIFrameElement) || !frame.contentWindow) {
    return;
  }

  frame.contentWindow.postMessage(
    {
      type: "GUC_SMARTMAIL_SCAN_PROGRESS",
      message
    },
    "*"
  );
}

function shouldActivateSmartMail() {
  if (location.hostname !== "mail.guc.edu.eg") {
    return false;
  }

  const locationText = `${location.pathname}${location.search}${location.hash}`.toLowerCase();
  const isLogin = /logon|login|auth|signin|signout|logout/.test(locationText);
  const isMailRoute = /path=\/mail|\/mail\b|mail$/.test(locationText);
  const hasMailUi = Boolean(document.querySelector("[role='main'], [role='option'], [role='listbox'], [aria-label*='Inbox' i]"));

  return !isLogin && (isMailRoute || hasMailUi);
}

function syncSmartMailRoute() {
  if (shouldActivateSmartMail()) {
    createSmartMailPanel();
    if (!mutationObserver) {
      observeMailChanges();
    }
    return;
  }

  removeSmartMailPanel();
}

async function postVisibleMail(limit = 25, options = {}) {
  const frame = document.getElementById(SMARTMAIL_FRAME_ID);
  if (!(frame instanceof HTMLIFrameElement) || !frame.contentWindow) {
    return;
  }

  try {
    postScanProgress("Scanning rendered mailbox...");
    const result = options.scanLoadedRows
      ? await scanLatestMail(limit)
      : { messages: scrapeVisibleMail(limit), diagnostics: { scannedPages: 1, restoredScroll: true } };

    frame.contentWindow.postMessage(
      {
        type: "GUC_SMARTMAIL_VISIBLE_MAIL",
        messages: result.messages,
        diagnostics: result.diagnostics
      },
      "*"
    );
  } catch (error) {
    frame.contentWindow.postMessage(
      {
        type: "GUC_SMARTMAIL_SCAN_FAILED",
        message: error instanceof Error ? error.message : "Rendered mailbox scan failed"
      },
      "*"
    );
  }
}

async function scanLatestMail(limit = 25) {
  const deadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS;
  const scrollContainer = findMailScrollContainer();
  if (!scrollContainer) {
    const messages = await scrapeVisibleMailWithBodies(limit, 0, new Set(), deadline);
    return {
      messages,
      diagnostics: {
        scannedPages: 1,
        openedRows: messages.filter((message) => message.body).length,
        restoredScroll: true,
        strategy: "deep-rendered-scan",
        timedOut: Date.now() >= deadline
      }
    };
  }

  const originalTop = scrollContainer.scrollTop;
  const originallySelected = findSelectedMailRow();
  const messagesById = new Map();
  let previousCount = -1;
  let stalledPages = 0;
  let scannedPages = 0;
  let openedRows = 0;
  const maxPages = Math.min(24, Math.max(3, Math.ceil(limit / 12) + 2));

  scrollContainer.scrollTop = 0;
  await waitForRows(deadline);

  for (let page = 0; page < maxPages && messagesById.size < limit && Date.now() < deadline; page += 1) {
    scannedPages += 1;
    const countBeforePage = messagesById.size;
    const scanned = await scrapeVisibleMailWithBodies(limit - messagesById.size, messagesById.size, new Set(messagesById.keys()), deadline);
    scanned.forEach((message) => messagesById.set(message.id, message));
    openedRows += scanned.filter((message) => message.body).length;
    postScanProgress(`Reading email bodies ${messagesById.size}/${limit}...`);

    if (messagesById.size === countBeforePage) {
      stalledPages += 1;
    } else {
      stalledPages = 0;
    }

    if ((messagesById.size === previousCount && isNearBottom(scrollContainer)) || stalledPages >= 3) {
      break;
    }

    previousCount = messagesById.size;
    scrollContainer.scrollTop += Math.max(240, Math.floor(scrollContainer.clientHeight * 0.82));
    await waitForRows(deadline);
  }

  scrollContainer.scrollTop = originalTop;
  await waitForRows(deadline);
  restoreSelectedMailRow(originallySelected);

  return {
    messages: Array.from(messagesById.values()).slice(0, limit),
    diagnostics: { scannedPages, openedRows, restoredScroll: true, strategy: "deep-rendered-scan", timedOut: Date.now() >= deadline }
  };
}

function scrapeVisibleMail(limit = 25) {
  const candidates = findMailRows();
  const openMessage = findOpenMessageDetail();
  const messages = candidates.map((row, index) => rowToMessage(row, index, openMessage)).filter(Boolean);
  return dedupeMessages(messages).slice(0, limit);
}

async function scrapeVisibleMailWithBodies(limit = 25, offset = 0, seenIds = new Set(), deadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS) {
  const rows = findMailRows();
  const messages = [];

  for (let index = 0; index < rows.length && messages.length < limit && Date.now() < deadline; index += 1) {
    const row = rows[index];
    const previewMessage = rowToMessage(row, offset + index, null);
    if (!previewMessage) {
      continue;
    }

    if (seenIds.has(previewMessage.id)) {
      continue;
    }
    seenIds.add(previewMessage.id);

    const previousBody = findOpenMessageDetail()?.body || "";
    await openMailRow(row);
    const openMessage = await waitForOpenMessage(previewMessage, previousBody, deadline);
    const fullMessage = rowToMessage(row, offset + index, openMessage, Boolean(openMessage)) || previewMessage;

    messages.push({
      ...fullMessage,
      body: openMessage?.body || fullMessage.body,
      preview: fullMessage.preview || openMessage?.body?.slice(0, 360) || previewMessage.preview
    });
  }

  return dedupeMessages(messages);
}

function findMailRows() {
  const selectors = [
    "[role='option']",
    "[role='row'][aria-selected]",
    "[role='listitem']",
    ".lvHighlightAllClass",
    ".lvItem",
    "[data-convid]",
    "[aria-label*='Unread']",
    "[aria-label*='Read']"
  ];

  const nodes = selectors
    .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
    .filter((node) => !node.closest(`#${SMARTMAIL_ROOT_ID}`) && node.id !== SMARTMAIL_BUTTON_ID);

  return Array.from(new Set(nodes)).filter((node) => {
    const text = normalizeText(node.textContent);
    const rect = node.getBoundingClientRect();
    return text.length > 24 && text.length < 1600 && rect.width > 120 && rect.height > 18 && /[A-Za-z]/.test(text);
  });
}

function rowToMessage(node, index, openMessage, forceOpenBody = false) {
  const text = normalizeText(node.textContent);
  if (!text) {
    return null;
  }

  const aria = normalizeText(node.getAttribute("aria-label"));
  const title = normalizeText(node.getAttribute("title"));
  const lines = extractLines(node, `${aria} ${title} ${text}`);
  const rawSender = pickSender(node, lines);
  const rawSubject = pickSubject(node, lines, text);
  const fields = normalizeMessageFields(rawSender, rawSubject, text);
  const sender = fields.sender;
  const subject = fields.subject;
  const preview = pickPreview(node, lines, subject, text);
  const openBody = forceOpenBody || matchesOpenMessage(subject, sender, openMessage) ? openMessage?.body || "" : "";
  const id = node.getAttribute("data-convid") || node.getAttribute("data-itemid") || node.id || `guc-mail-${hashText(`${sender}|${subject}|${preview}`)}`;

  if (looksLikeDraft(sender, subject, preview)) {
    return null;
  }

  return {
    id,
    subject: subject.slice(0, 180),
    sender: sender.slice(0, 90),
    receivedAt: inferReceivedAt(`${aria} ${title} ${text}`),
    preview: preview.slice(0, 360),
    body: openBody ? openBody.slice(0, 4000) : undefined,
    isRead: !/unread/i.test(`${aria} ${node.className}`),
    hasAttachments: /attach|paperclip|attachment/i.test(`${aria} ${text}`)
  };
}

function normalizeMessageFields(sender, subject, fullText) {
  const combined = normalizeText(`${sender} ${subject} ${fullText}`);
  const headerMatch = combined.match(/\bFrom\s+(.{2,120}?),\s*Subject\s+(.{4,180}?)(?:\s+(?:To|Cc|Sent|Received|This message|However|Course Name|Dear|Kindly|Please)\b|$)/i);

  if (headerMatch) {
    return {
      sender: cleanSender(headerMatch[1]),
      subject: cleanSubject(headerMatch[2])
    };
  }

  return {
    sender: cleanSender(sender),
    subject: cleanSubject(subject)
  };
}

function cleanSender(value) {
  return stripMailChrome(value)
    .replace(/^\s*From\s+/i, "")
    .replace(/,\s*Subject\b.*$/i, "")
    .replace(/<[^>]+>/g, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .trim() || "GUC Mail";
}

function cleanSubject(value) {
  return stripMailChrome(value)
    .replace(/^\s*Subject\s+/i, "")
    .replace(/^\[?draft\]?\s*/i, "")
    .replace(/\b(To|Cc|Sent):\s.*$/i, "")
    .trim() || "Visible mail item";
}

function looksLikeDraft(sender, subject, preview) {
  return /^\s*\[?draft\]?/i.test(sender) || /^\s*\[?draft\]?/i.test(subject) || /^\s*\[?draft\]?/i.test(preview);
}

function findOpenMessageDetail() {
  const readingPane = findReadingPane();
  if (!readingPane) {
    return null;
  }

  const text = normalizeText(getElementText(readingPane));
  if (text.length < 80) {
    return null;
  }

  const lines = extractLines(readingPane, text);
  const subject = pickSubject(readingPane, lines, text);
  const sender = pickSender(readingPane, lines);
  const bodyElement = findMessageBodyElement(readingPane);
  const bodySource = getElementText(bodyElement || readingPane);
  const body = cleanReadingPaneBody(bodySource, subject, sender);

  if (body.length < 40) {
    return null;
  }

  return {
    subject,
    sender,
    body: body || text
  };
}

function findReadingPane() {
  const selectors = [
    "[role='document']",
    "[aria-label*='message body' i]",
    "[aria-label='Message body' i]",
    "[aria-label*='reading pane' i]",
    "[class*='reading' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]"
  ];

  const candidates = selectors
    .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
    .filter((node) => !node.closest(`#${SMARTMAIL_ROOT_ID}`));

  return candidates
    .filter((node) => {
      const text = normalizeText(node.textContent);
      const rect = node.getBoundingClientRect();
      return text.length > 80 && rect.width > 240 && rect.height > 120;
    })
    .sort((a, b) => normalizeText(b.textContent).length - normalizeText(a.textContent).length)[0] || null;
}

function findMessageBodyElement(readingPane) {
  const selectors = [
    "[aria-label='Message body' i]",
    "[aria-label*='message body' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]",
    "[role='document']"
  ];

  const candidates = selectors
    .flatMap((selector) => Array.from(readingPane.querySelectorAll(selector)))
    .filter((node) => node !== readingPane);

  return candidates
    .filter((node) => {
      const text = normalizeText(getElementText(node));
      const rect = node.getBoundingClientRect();
      return text.length > 40 && rect.width > 160 && rect.height > 20;
    })
    .sort((a, b) => scoreBodyElement(b) - scoreBodyElement(a))[0] || null;
}

function scoreBodyElement(node) {
  const text = normalizeText(getElementText(node));
  const chromePenalty = countMatches(text, /\b(reply all|message contents|collapse messages|expanded|forward|archive|delete)\b/gi) * 180;
  return text.length - chromePenalty;
}

function cleanReadingPaneBody(value, subject, sender) {
  const normalized = String(value || "")
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, "")
    .replace(/\r/g, "\n")
    .replace(/\b(Collapse messages|Expanded Message Contents|Message Contents|Expanded)\b/gi, "\n")
    .replace(/\b(Show trimmed content|Download|Open in new window|More actions)\b/gi, "\n");

  const lines = normalized
    .split(/\n+|\s{3,}|\s+\|\s+/)
    .map(stripMailChrome)
    .map(removeInlineMailChrome)
    .map((line) => removeHeaderPrefix(line, subject, sender))
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => isBodyContentLine(line, subject, sender));

  return dedupeStrings(lines).join(" ").replace(/\s+/g, " ").trim();
}

function removeInlineMailChrome(value) {
  return normalizeText(value)
    .replace(/\b(reply all|forward|archive|delete|mark as unread|categorize|flag)\b\s*/gi, "")
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun)\s+\d{1,2}\/\d{1,2},?\s+\d{1,2}:\d{2}\s*(am|pm)?\b/gi, "")
    .replace(/\b(from|to|cc|bcc|sent):\s*[^,;]{0,140}/gi, "")
    .trim();
}

function removeHeaderPrefix(value, subject, sender) {
  let next = normalizeText(value);
  const senderPrefix = normalizeText(sender).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const subjectPrefix = normalizeText(subject).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  if (senderPrefix) {
    next = next.replace(new RegExp(`^${senderPrefix}\\b\\s*`, "i"), "");
  }

  if (subjectPrefix) {
    next = next.replace(new RegExp(`^${subjectPrefix}\\b\\s*`, "i"), "");
  }

  return next
    .replace(/^[^<>]{1,90}<[^>]{2,120}>\s*/i, "")
    .replace(/^\d{1,2}:\d{2}\s*(am|pm)?\s*/i, "")
    .trim();
}

function isBodyContentLine(line, subject, sender) {
  if (line.length < 6 || line === subject || line === sender) {
    return false;
  }

  if (normalizeForMatch(line) === normalizeForMatch(subject) || normalizeForMatch(line) === normalizeForMatch(sender)) {
    return false;
  }

  return !isUiNoise(line) && !isMailChromeLine(line);
}

function isMailChromeLine(value) {
  return /^(reply|reply all|forward|archive|delete|mark as unread|more actions|message contents|collapse messages|expanded|show trimmed content)$/i.test(value) ||
    /^(from|to|cc|bcc|sent|date):/i.test(value) ||
    /^reply all\b/i.test(value) ||
    /\b(message contents|collapse messages|expanded message contents)\b/i.test(value);
}

function stripReadingPaneChrome(lines, subject, sender) {
  return lines
    .map(stripMailChrome)
    .map(removeInlineMailChrome)
    .filter((line) => {
      if (line.length < 8 || line === subject || line === sender) {
        return false;
      }
      return !isUiNoise(line) && !isMailChromeLine(line);
    });
}

function matchesOpenMessage(subject, sender, openMessage) {
  if (!openMessage) {
    return false;
  }

  const rowSubject = normalizeForMatch(subject);
  const openSubject = normalizeForMatch(openMessage.subject);
  const rowSender = normalizeForMatch(sender);
  const openSender = normalizeForMatch(openMessage.sender);

  return Boolean(
    rowSubject &&
      openSubject &&
      (rowSubject.includes(openSubject) || openSubject.includes(rowSubject)) &&
      (!rowSender || !openSender || rowSender.includes(openSender) || openSender.includes(rowSender))
  );
}

async function openMailRow(row) {
  row.scrollIntoView({ block: "center", inline: "nearest" });
  await wait(80);

  const clickable = row.closest("[role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass") || row;
  clickable.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
  clickable.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
  clickable.click();
}

async function waitForOpenMessage(previewMessage, previousBody, scanDeadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS) {
  const deadline = Math.min(Date.now() + ROW_BODY_WAIT_MS, scanDeadline);

  while (Date.now() < deadline) {
    const openMessage = findOpenMessageDetail();
    if (
      openMessage?.body &&
      (matchesOpenMessage(previewMessage.subject, previewMessage.sender, openMessage) || openMessage.body !== previousBody)
    ) {
      return openMessage;
    }
    await wait(100);
  }

  const openMessage = findOpenMessageDetail();
  if (openMessage?.body && matchesOpenMessage(previewMessage.subject, previewMessage.sender, openMessage)) {
    return openMessage;
  }

  return null;
}

async function waitForRows(scanDeadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS) {
  const deadline = Math.min(Date.now() + 900, scanDeadline);
  while (Date.now() < deadline) {
    if (findMailRows().length > 0) {
      return;
    }
    await wait(100);
  }
}

function findSelectedMailRow() {
  const selected = document.querySelector("[role='option'][aria-selected='true'], [role='row'][aria-selected='true'], .lvHighlightAllClass");
  if (!selected) {
    return null;
  }

  const message = rowToMessage(selected, 0, null);
  return message ? { id: message.id, subject: message.subject, sender: message.sender } : null;
}

function restoreSelectedMailRow(selected) {
  if (!selected) {
    return;
  }

  const row = findMailRows()
    .map((candidate) => ({ row: candidate, message: rowToMessage(candidate, 0, null) }))
    .find(({ message }) => message && (message.id === selected.id || matchesOpenMessage(message.subject, message.sender, selected)));

  if (row) {
    void openMailRow(row.row);
  }
}

function extractLines(node, fallbackText) {
  const visibleParts = Array.from(node.querySelectorAll("[title], [aria-label], span, div"))
    .map((child) => normalizeText(child.getAttribute("title") || child.getAttribute("aria-label") || child.textContent))
    .filter((value) => value.length > 1 && value.length < 260);

  const textParts = fallbackText
    .split(/\n| {2,}|\s(?=(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s)|\s(?=\d{1,2}:\d{2})/i)
    .map(normalizeText)
    .filter(Boolean);

  return dedupeStrings([...visibleParts, ...textParts]).filter((line) => !isUiNoise(line));
}

function pickSender(node, lines) {
  const explicit = firstText(node, [
    "[data-testid*='sender' i]",
    "[class*='sender' i]",
    "[aria-label*='from' i]",
    "[title*='@guc' i]"
  ]);

  if (explicit) {
    return stripMailChrome(explicit);
  }

  return stripMailChrome(lines.find((line) => !looksLikeDate(line) && !looksLikeSubjectPrefix(line)) || "GUC Mail");
}

function pickSubject(node, lines, fullText) {
  const explicit = firstText(node, [
    "[data-testid*='subject' i]",
    "[class*='subject' i]",
    "[aria-label*='subject' i]"
  ]);

  if (explicit) {
    return stripMailChrome(explicit);
  }

  const subject = lines.find((line) => line.length > 8 && !looksLikeDate(line) && line !== lines[0]);
  return stripMailChrome(subject || inferSubject(fullText));
}

function pickPreview(node, lines, subject, fullText) {
  const explicit = firstText(node, [
    "[data-testid*='preview' i]",
    "[class*='preview' i]",
    "[class*='snippet' i]"
  ]);

  if (explicit) {
    return stripMailChrome(explicit);
  }

  const preview = lines.find((line) => line.length > 20 && line !== subject && !looksLikeDate(line));
  return stripMailChrome(preview || fullText);
}

function firstText(node, selectors) {
  for (const selector of selectors) {
    const element = node.querySelector(selector);
    const value = normalizeText(element?.getAttribute("title") || element?.getAttribute("aria-label") || element?.textContent);
    if (value) {
      return value;
    }
  }
  return "";
}

function inferSubject(text) {
  const match = text.match(/(?:\[EXTERNAL EMAIL\]\s*-\s*)?([^.!?]{12,160})/i);
  return normalizeText(match?.[1] || text).slice(0, 160);
}

function inferReceivedAt(text) {
  const lower = text.toLowerCase();
  const now = new Date();
  if (/\byesterday\b/.test(lower)) {
    now.setDate(now.getDate() - 1);
    return now.toISOString();
  }
  if (/\b(mon|tue|wed|thu|fri|sat|sun)(day)?\b/i.test(text)) {
    return now.toISOString();
  }
  return now.toISOString();
}

function findMailScrollContainer() {
  const rows = findMailRows();
  const rowContainer = rows
    .map((row) => closestScrollable(row))
    .find(Boolean);

  if (rowContainer) {
    return rowContainer;
  }

  return Array.from(document.querySelectorAll("div, section, main"))
    .filter((element) => element.scrollHeight > element.clientHeight + 180)
    .sort((a, b) => b.clientHeight - a.clientHeight)[0];
}

function closestScrollable(node) {
  let current = node.parentElement;
  while (current && current !== document.body) {
    const style = window.getComputedStyle(current);
    const canScroll = /(auto|scroll)/.test(style.overflowY) && current.scrollHeight > current.clientHeight + 80;
    if (canScroll) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function isNearBottom(element) {
  return element.scrollTop + element.clientHeight >= element.scrollHeight - 24;
}

function dedupeMessages(messages) {
  const seen = new Set();
  return messages.filter((message) => {
    const key = `${message.sender}|${message.subject}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function dedupeStrings(values) {
  const seen = new Set();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function stripMailChrome(value) {
  return normalizeText(value)
    .replace(/\b(unread|read|attachment|flagged|selected|conversation)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isUiNoise(value) {
  return /^(inbox|drafts|sent items|deleted items|junk|filter|reply|reply all|forward|archive|delete|move to|categories|message contents|collapse messages|expanded|show trimmed content)$/i.test(value);
}

function looksLikeDate(value) {
  return /\b(yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}:\d{2}\s*(am|pm)?)\b/i.test(value);
}

function looksLikeSubjectPrefix(value) {
  return /^\[?(external email|re|fw|fwd)\]?/i.test(value);
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function getElementText(element) {
  if (!element) {
    return "";
  }

  return "innerText" in element ? element.innerText : element.textContent;
}

function countMatches(value, pattern) {
  return Array.from(String(value || "").matchAll(pattern)).length;
}

function normalizeForMatch(value) {
  return stripMailChrome(value)
    .toLowerCase()
    .replace(/^(re|fw|fwd):\s*/i, "")
    .replace(/[^a-z0-9@guc.edu.eg]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hashText(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function observeMailChanges() {
  let timeoutId = 0;
  mutationObserver = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => mutation.target instanceof Element && mutation.target.closest(`#${SMARTMAIL_ROOT_ID}`))) {
      return;
    }
    if (!shouldActivateSmartMail()) {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(syncSmartMailRoute, 300);
    }
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

window.addEventListener("message", (event) => {
  if (event.data?.type === "GUC_SMARTMAIL_REQUEST_SCAN") {
    const limit = Number.isFinite(event.data.limit) ? Number(event.data.limit) : 25;
    void postVisibleMail(limit, { scanLoadedRows: true });
  }
});

window.addEventListener("hashchange", syncSmartMailRoute);
window.addEventListener("popstate", syncSmartMailRoute);
window.setTimeout(syncSmartMailRoute, 300);
window.setTimeout(syncSmartMailRoute, 1200);
