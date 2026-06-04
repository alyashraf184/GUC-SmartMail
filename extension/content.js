const SMARTMAIL_ROOT_ID = "guc-smartmail-root";
const SMARTMAIL_FRAME_ID = "guc-smartmail-frame";
const SMARTMAIL_BUTTON_ID = "guc-smartmail-toggle";
const PANEL_WIDTH = 384;
const TOP_BAR_CLEARANCE = 52;

function createSmartMailPanel() {
  if (document.getElementById(SMARTMAIL_ROOT_ID)) {
    return;
  }

  const root = document.createElement("div");
  root.id = SMARTMAIL_ROOT_ID;
  root.style.position = "fixed";
  root.style.top = `${TOP_BAR_CLEARANCE}px`;
  root.style.right = "0";
  root.style.bottom = "0";
  root.style.zIndex = "2147483647";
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
  toggle.style.zIndex = "2147483647";
  toggle.style.minHeight = "36px";
  toggle.style.padding = "0 13px";
  toggle.style.border = "0";
  toggle.style.borderRadius = "8px";
  toggle.style.color = "#fff";
  toggle.style.background = "#1e7888";
  toggle.style.boxShadow = "0 10px 24px rgba(30, 120, 136, 0.28)";
  toggle.style.font = "700 13px Inter, Segoe UI, sans-serif";
  toggle.style.cursor = "pointer";

  let isOpen = true;
  toggle.addEventListener("click", () => {
    isOpen = !isOpen;
    root.style.transform = isOpen ? "translateX(0)" : `translateX(${PANEL_WIDTH}px)`;
    toggle.style.right = isOpen ? `${PANEL_WIDTH + 12}px` : "18px";
    toggle.textContent = isOpen ? "SmartMail" : "Open SmartMail";
  });

  root.append(frame);
  document.documentElement.append(root, toggle);

  frame.addEventListener("load", () => {
    postVisibleMail();
  });
}

function postVisibleMail(limit = 25) {
  const frame = document.getElementById(SMARTMAIL_FRAME_ID);
  if (!(frame instanceof HTMLIFrameElement) || !frame.contentWindow) {
    return;
  }

  frame.contentWindow.postMessage(
    {
      type: "GUC_SMARTMAIL_VISIBLE_MAIL",
      messages: scrapeVisibleMail(limit)
    },
    "*"
  );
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
    ".lvHighlightAllClass",
    ".lvItem",
    "[data-convid]",
    "[aria-label*='Unread']",
    "[aria-label*='Read']"
  ];

  const nodes = selectors.flatMap((selector) => Array.from(document.querySelectorAll(selector)));
  return nodes.filter((node) => {
    const text = normalizeText(node.textContent);
    return text.length > 24 && text.length < 1200 && /[A-Za-z]/.test(text);
  });
}

function rowToMessage(node, index) {
  const text = normalizeText(node.textContent);
  if (!text) {
    return null;
  }

  const lines = text
    .split(/\n| {2,}/)
    .map(normalizeText)
    .filter(Boolean);

  const sender = lines[0] || "GUC Mail";
  const subject = lines[1] || inferSubject(text);
  const preview = lines.slice(2).join(" ") || text;
  const aria = node.getAttribute("aria-label") || "";

  return {
    id: node.getAttribute("data-convid") || node.id || `guc-mail-${index}-${hashText(text)}`,
    subject: subject.slice(0, 180),
    sender: sender.slice(0, 90),
    receivedAt: new Date().toISOString(),
    preview: preview.slice(0, 280),
    isRead: !/unread/i.test(`${aria} ${node.className}`),
    hasAttachments: /attach|paperclip/i.test(`${aria} ${text}`)
  };
}

function inferSubject(text) {
  const match = text.match(/(?:\[EXTERNAL EMAIL\]\s*-\s*)?([^.!?]{12,160})/i);
  return normalizeText(match?.[1] || text).slice(0, 160);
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

function observeMailChanges() {
  let timeoutId = 0;
  const observer = new MutationObserver(() => {
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(postVisibleMail, 400);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

window.addEventListener("message", (event) => {
  if (event.data?.type !== "GUC_SMARTMAIL_REQUEST_SCAN") {
    return;
  }

  const limit = Number.isFinite(event.data.limit) ? Number(event.data.limit) : 25;
  postVisibleMail(limit);
});

createSmartMailPanel();
observeMailChanges();
window.setTimeout(postVisibleMail, 1000);
