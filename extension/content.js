const SMARTMAIL_ROOT_ID = "guc-smartmail-root";
const SMARTMAIL_FRAME_ID = "guc-smartmail-frame";
const SMARTMAIL_BUTTON_ID = "guc-smartmail-toggle";
const SMARTMAIL_STYLE_ID = "guc-smartmail-layout-style";
const SMARTMAIL_ACTIVE_CLASS = "guc-smartmail-active";
const SMARTMAIL_OPEN_CLASS = "guc-smartmail-open";
const PANEL_WIDTH = 480;
const TOP_BAR_CLEARANCE = 0;
const rowCache = new Map();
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
  rowCache.clear();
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
}

async function scanLatestMail(limit = 25) {
  rowCache.clear();

  const scrollContainer = findMailScrollContainer();
  if (!scrollContainer) {
    return {
      messages: scrapeVisibleMail(limit),
      diagnostics: { scannedPages: 1, restoredScroll: true, strategy: "visible-only" }
    };
  }

  const originalTop = scrollContainer.scrollTop;
  const messagesById = new Map();
  let previousCount = -1;
  let scannedPages = 0;
  const maxPages = Math.min(14, Math.max(3, Math.ceil(limit / 12) + 2));

  scrollContainer.scrollTop = 0;
  await wait(220);

  for (let page = 0; page < maxPages && messagesById.size < limit; page += 1) {
    scannedPages += 1;
    scrapeVisibleMail(limit).forEach((message) => messagesById.set(message.id, message));

    if (messagesById.size === previousCount && isNearBottom(scrollContainer)) {
      break;
    }

    previousCount = messagesById.size;
    scrollContainer.scrollTop += Math.max(240, Math.floor(scrollContainer.clientHeight * 0.82));
    await wait(260);
  }

  scrollContainer.scrollTop = originalTop;

  return {
    messages: Array.from(messagesById.values()).slice(0, limit),
    diagnostics: { scannedPages, restoredScroll: true, strategy: "scroll-scan" }
  };
}

function scrapeVisibleMail(limit = 25) {
  const candidates = findMailRows();
  const messages = candidates.map(rowToMessage).filter(Boolean);
  return dedupeMessages(messages).slice(0, limit);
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

function rowToMessage(node, index) {
  const text = normalizeText(node.textContent);
  if (!text) {
    return null;
  }

  const aria = normalizeText(node.getAttribute("aria-label"));
  const title = normalizeText(node.getAttribute("title"));
  const lines = extractLines(node, `${aria} ${title} ${text}`);
  const sender = pickSender(node, lines);
  const subject = pickSubject(node, lines, text);
  const preview = pickPreview(node, lines, subject, text);
  const id = node.getAttribute("data-convid") || node.getAttribute("data-itemid") || node.id || `guc-mail-${hashText(`${sender}|${subject}|${preview}`)}`;

  rowCache.set(id, node);

  return {
    id,
    subject: subject.slice(0, 180),
    sender: sender.slice(0, 90),
    receivedAt: inferReceivedAt(`${aria} ${title} ${text}`),
    preview: preview.slice(0, 360),
    body: preview.slice(0, 500),
    isRead: !/unread/i.test(`${aria} ${node.className}`),
    hasAttachments: /attach|paperclip|attachment/i.test(`${aria} ${text}`)
  };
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

async function openSourceMessage(target) {
  const id = String(target?.id || "");
  const subject = normalizeText(target?.subject);
  const sender = normalizeText(target?.sender);
  const webLink = String(target?.webLink || "");
  const row = rowCache.get(id);

  if (clickMailRow(row)) {
    return;
  }

  const visibleMatch = findVisibleRowByMessage(subject, sender);
  if (clickMailRow(visibleMatch)) {
    return;
  }

  const scannedMatch = await findRowByScrolling(subject, sender);
  if (clickMailRow(scannedMatch)) {
    return;
  }

  if (webLink) {
    window.location.href = webLink;
  }
}

function clickMailRow(row) {
  if (!row || !document.contains(row)) {
    return false;
  }

  row.scrollIntoView({ block: "center", inline: "nearest" });
  row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, cancelable: true, view: window }));
  row.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
  row.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
  row.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
  return true;
}

function findVisibleRowByMessage(subject, sender) {
  if (!subject && !sender) {
    return null;
  }

  return findMailRows().find((row) => rowMatchesMessage(row, subject, sender)) ?? null;
}

async function findRowByScrolling(subject, sender) {
  const scrollContainer = findMailScrollContainer();
  if (!scrollContainer || (!subject && !sender)) {
    return null;
  }

  const originalTop = scrollContainer.scrollTop;
  const maxPages = 80;
  scrollContainer.scrollTop = 0;
  await wait(220);

  for (let page = 0; page < maxPages; page += 1) {
    const match = findVisibleRowByMessage(subject, sender);
    if (match || isNearBottom(scrollContainer)) {
      if (!match) {
        scrollContainer.scrollTop = originalTop;
      }
      return match ?? null;
    }

    const previousTop = scrollContainer.scrollTop;
    scrollContainer.scrollTop += Math.max(220, Math.floor(scrollContainer.clientHeight * 0.75));
    await wait(220);
    if (Math.abs(scrollContainer.scrollTop - previousTop) < 8) {
      break;
    }
  }

  scrollContainer.scrollTop = originalTop;
  return null;
}

function rowMatchesMessage(row, subject, sender) {
  const text = normalizeText(row.textContent).toLowerCase();
  const normalizedSubject = subject.toLowerCase();
  const normalizedSender = sender.toLowerCase();
  const subjectMatch = normalizedSubject.length > 8 && text.includes(normalizedSubject.slice(0, 80));
  const senderMatch = normalizedSender.length > 3 && text.includes(normalizedSender.slice(0, 50));
  return subjectMatch || (senderMatch && normalizedSubject.split(/\s+/).some((word) => word.length > 5 && text.includes(word)));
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
  return /^(inbox|drafts|sent items|deleted items|junk|filter|reply|archive|delete|move to|categories)$/i.test(value);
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

  if (event.data?.type === "GUC_SMARTMAIL_OPEN_MESSAGE") {
    void openSourceMessage(event.data);
  }
});

window.addEventListener("hashchange", syncSmartMailRoute);
window.addEventListener("popstate", syncSmartMailRoute);
window.setTimeout(syncSmartMailRoute, 300);
window.setTimeout(syncSmartMailRoute, 1200);
