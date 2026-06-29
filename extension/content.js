const SMARTMAIL_ROOT_ID = "guc-smartmail-root";
const SMARTMAIL_FRAME_ID = "guc-smartmail-frame";
const SMARTMAIL_BUTTON_ID = "guc-smartmail-toggle";
const SMARTMAIL_STYLE_ID = "guc-smartmail-layout-style";
const DARK_MODE_BUTTON_ID = "guc-smartmail-dark-toggle";
const DARK_MODE_STYLE_ID = "guc-smartmail-dark-style";
const SMARTMAIL_ACTIVE_CLASS = "guc-smartmail-active";
const SMARTMAIL_OPEN_CLASS = "guc-smartmail-open";
const DARK_MODE_CLASS = "guc-smartmail-dark";
const DARK_MODE_STORAGE_KEY = "guc-smartmail-dark-mode";
const DARK_MODE_PATCHED_ATTR = "data-guc-smartmail-dark-patched";
const DARK_MODE_ORIGINAL_BACKGROUND_ATTR = "data-guc-smartmail-original-bg";
const DARK_MODE_ORIGINAL_COLOR_ATTR = "data-guc-smartmail-original-color";
const DARK_MODE_ORIGINAL_BORDER_ATTR = "data-guc-smartmail-original-border";
const DARK_MODE_ORIGINAL_IMAGE_ATTR = "data-guc-smartmail-original-bg-image";
const DARK_MODE_ORIGINAL_FILTER_ATTR = "data-guc-smartmail-original-filter";
const DARK_MODE_ORIGINAL_BLEND_ATTR = "data-guc-smartmail-original-mix-blend-mode";
const DARK_MODE_ORIGINAL_OPACITY_ATTR = "data-guc-smartmail-original-opacity";
const DARK_MODE_ORIGINAL_WIDTH_ATTR = "data-guc-smartmail-original-width";
const DARK_MODE_ORIGINAL_MIN_WIDTH_ATTR = "data-guc-smartmail-original-min-width";
const DARK_MODE_ORIGINAL_MAX_WIDTH_ATTR = "data-guc-smartmail-original-max-width";
const DARK_MODE_ORIGINAL_FLEX_BASIS_ATTR = "data-guc-smartmail-original-flex-basis";
const DARK_MODE_ORIGINAL_MARGIN_ATTR = "data-guc-smartmail-original-margin";
const DARK_MODE_ORIGINAL_PADDING_ATTR = "data-guc-smartmail-original-padding";
const DARK_MODE_ORIGINAL_BORDER_STYLE_ATTR = "data-guc-smartmail-original-border-style";
const DARK_MODE_ORIGINAL_BORDER_RADIUS_ATTR = "data-guc-smartmail-original-border-radius";
const DARK_MODE_ORIGINAL_OVERFLOW_ATTR = "data-guc-smartmail-original-overflow";
const DARK_MODE_ORIGINAL_OUTLINE_ATTR = "data-guc-smartmail-original-outline";
const DARK_MODE_HOVER_ROW_CLASS = "guc-smartmail-dark-hover-row";
const DARK_MODE_SIDEBAR_HOVER_CLASS = "guc-smartmail-dark-sidebar-hover";
const MAIL_LIST_ROW_SELECTOR = "[role='listbox'] [role='option'], [role='listbox'] [role='row'], [role='listbox'] [role='listitem'], [role='option'], [role='row'][aria-selected], [role='listitem'], .lvItem, .lvHighlightAllClass";
const INBOX_HEADER_SURFACE = "#101317";
const MAIL_LIST_SURFACE = "#191d22";
const DEFAULT_PANEL_WIDTH = 430;
const MIN_PANEL_WIDTH = 360;
const MAX_PANEL_WIDTH = 920;
const PANEL_WIDTH_VAR = "--guc-smartmail-panel-width";
const PANEL_WIDTH_STORAGE_KEY = "guc-smartmail-panel-width";
const TOP_BAR_CLEARANCE = 0;
const FALLBACK_SCAN_TIMEOUT_MS = 70000;
const ROW_BODY_WAIT_MS = 650;
const DARK_MODE_MUTATION_DELAY_MS = 360;
const DARK_MODE_FULL_FIX_INTERVAL_MS = 1800;
let isPanelOpen = true;
let mutationObserver;
let currentPanelWidth = DEFAULT_PANEL_WIDTH;
let darkModeFixTimer = 0;
let darkModeScrollFrame = 0;
let darkModeScrollFixTimer = 0;
let darkModeLastFullFixAt = 0;
let isApplyingDarkModeFixes = false;
let activeScanController = null;
let currentDarkModeHoverRow = null;
let currentDarkModeSidebarHoverRow = null;

function createSmartMailPanel() {
  if (document.getElementById(SMARTMAIL_ROOT_ID)) {
    ensureDarkModeToggle();
    return;
  }

  ensureLayoutStyle();
  ensureDarkModeStyle();
  applyStoredDarkMode();
  setPanelWidth(readStoredPanelWidth(), { persist: false });
  isPanelOpen = true;
  document.documentElement.classList.add(SMARTMAIL_ACTIVE_CLASS, SMARTMAIL_OPEN_CLASS);

  const root = document.createElement("div");
  root.id = SMARTMAIL_ROOT_ID;
  root.style.position = "fixed";
  root.style.top = `${TOP_BAR_CLEARANCE}px`;
  root.style.right = "0";
  root.style.bottom = "0";
  root.style.zIndex = "2147483646";
  root.style.width = `var(${PANEL_WIDTH_VAR})`;
  root.style.maxWidth = "100vw";
  root.style.height = `calc(100vh - ${TOP_BAR_CLEARANCE}px)`;
  root.style.borderLeft = "1px solid rgba(88, 102, 117, 0.48)";
  root.style.boxShadow = "-22px 0 46px rgba(0, 0, 0, 0.46)";
  root.style.transition = "transform 180ms ease";

  const frame = document.createElement("iframe");
  frame.id = SMARTMAIL_FRAME_ID;
  frame.title = "GUC SmartMail";
  frame.src = chrome.runtime.getURL(`panel.html?surface=extension&dark=${document.documentElement.classList.contains(DARK_MODE_CLASS) ? "1" : "0"}`);
  frame.style.width = "100%";
  frame.style.height = "100%";
  frame.style.border = "0";
  frame.style.background = "#171a1f";
  frame.addEventListener("load", () => {
    postDarkModeToPanel(document.documentElement.classList.contains(DARK_MODE_CLASS));
  });

  const toggle = document.createElement("button");
  toggle.id = SMARTMAIL_BUTTON_ID;
  toggle.type = "button";
  toggle.textContent = "SmartMail";
  toggle.style.position = "fixed";
  toggle.style.right = getPanelToggleRight();
  toggle.style.bottom = "18px";
  toggle.style.zIndex = "2147483646";
  toggle.style.minHeight = "36px";
  toggle.style.padding = "0 13px";
  toggle.style.border = "0";
  toggle.style.borderRadius = "8px";
  toggle.style.color = "#dce3eb";
  toggle.style.background = "rgba(40, 127, 145, 0.72)";
  toggle.style.boxShadow = "0 8px 18px rgba(0, 0, 0, 0.22)";
  toggle.style.font = "700 13px Inter, Segoe UI, sans-serif";
  toggle.style.cursor = "pointer";
  toggle.style.opacity = "0.78";

  toggle.addEventListener("click", () => {
    isPanelOpen = !isPanelOpen;
    document.documentElement.classList.toggle(SMARTMAIL_OPEN_CLASS, isPanelOpen);
    root.style.transform = isPanelOpen ? "translateX(0)" : `translateX(${currentPanelWidth}px)`;
    toggle.style.right = getPanelToggleRight();
    toggle.textContent = isPanelOpen ? "SmartMail" : "Open SmartMail";
    styleSmartMailToggle(toggle);
    positionFallbackDarkModeToggle();
  });

  root.append(createResizeHandle(), frame);
  document.documentElement.append(root, toggle);
  updatePanelGeometry();
  ensureDarkModeToggle();
}

function ensureLayoutStyle() {
  if (document.getElementById(SMARTMAIL_STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = SMARTMAIL_STYLE_ID;
  style.textContent = `
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} body {
      box-sizing: border-box !important;
      padding-right: var(${PANEL_WIDTH_VAR}) !important;
      overflow-x: hidden !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS},
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} body {
      max-width: 100vw !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} body > *:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}):not(script):not(style):not(link):not(meta) {
      box-sizing: border-box !important;
      max-width: calc(100vw - var(${PANEL_WIDTH_VAR})) !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [role="main"],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} main,
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="app" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="layout" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="shell" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="split" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="reading" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="readPane" i],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="ReadingPane" i] {
      box-sizing: border-box !important;
      min-width: 0 !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [role="main"],
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} main {
      max-width: calc(100vw - var(${PANEL_WIDTH_VAR})) !important;
      margin-right: 0 !important;
      padding-right: 0 !important;
      overflow-x: hidden !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [role="main"] > *,
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} main > *,
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="split" i] > *,
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [class*="layout" i] > * {
      min-width: 0 !important;
      flex-shrink: 1 !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [style*="position: absolute" i][style*="right: 0" i]:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}),
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [style*="position:absolute" i][style*="right:0" i]:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}),
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [style*="position: fixed" i][style*="right: 0" i]:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}),
    html.${SMARTMAIL_ACTIVE_CLASS}.${SMARTMAIL_OPEN_CLASS} [style*="position:fixed" i][style*="right:0" i]:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}) {
      right: var(${PANEL_WIDTH_VAR}) !important;
      max-width: calc(100vw - var(${PANEL_WIDTH_VAR})) !important;
    }

    html.${SMARTMAIL_ACTIVE_CLASS}:not(.${SMARTMAIL_OPEN_CLASS}) body,
    html.${SMARTMAIL_ACTIVE_CLASS}:not(.${SMARTMAIL_OPEN_CLASS}) body > * {
      max-width: none !important;
      padding-right: 0 !important;
    }
  `;
  document.documentElement.append(style);
}

function removeSmartMailPanel() {
  document.getElementById(SMARTMAIL_ROOT_ID)?.remove();
  document.getElementById(SMARTMAIL_BUTTON_ID)?.remove();
  document.getElementById(DARK_MODE_BUTTON_ID)?.remove();
  document.documentElement.classList.remove(SMARTMAIL_ACTIVE_CLASS, SMARTMAIL_OPEN_CLASS, DARK_MODE_CLASS);
}

function createResizeHandle() {
  const handle = document.createElement("div");
  handle.setAttribute("aria-label", "Resize SmartMail sidebar");
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.title = "Drag to resize SmartMail";
  handle.style.position = "absolute";
  handle.style.top = "0";
  handle.style.left = "-5px";
  handle.style.bottom = "0";
  handle.style.width = "10px";
  handle.style.cursor = "col-resize";
  handle.style.zIndex = "2147483647";
  handle.style.background = "transparent";
  handle.style.touchAction = "none";

  const rail = document.createElement("span");
  rail.setAttribute("aria-hidden", "true");
  rail.style.position = "absolute";
  rail.style.top = "0";
  rail.style.left = "4px";
  rail.style.bottom = "0";
  rail.style.width = "2px";
  rail.style.background = "rgba(30, 120, 136, 0)";
  rail.style.transition = "background 140ms ease";
  handle.append(rail);

  handle.addEventListener("mouseenter", () => {
    rail.style.background = "rgba(30, 120, 136, 0.75)";
  });
  handle.addEventListener("mouseleave", () => {
    if (handle.getAttribute("data-dragging") !== "1") {
      rail.style.background = "rgba(30, 120, 136, 0)";
    }
  });
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.setAttribute("data-dragging", "1");
    rail.style.background = "rgba(30, 120, 136, 0.95)";
    document.documentElement.style.cursor = "col-resize";
    document.documentElement.style.userSelect = "none";
  });
  handle.addEventListener("pointermove", (event) => {
    if (handle.getAttribute("data-dragging") !== "1") {
      return;
    }
    setPanelWidth(window.innerWidth - event.clientX);
  });
  handle.addEventListener("pointerup", (event) => {
    if (handle.getAttribute("data-dragging") !== "1") {
      return;
    }
    handle.releasePointerCapture(event.pointerId);
    handle.removeAttribute("data-dragging");
    rail.style.background = "rgba(30, 120, 136, 0)";
    document.documentElement.style.cursor = "";
    document.documentElement.style.userSelect = "";
    setPanelWidth(currentPanelWidth);
  });
  handle.addEventListener("pointercancel", () => {
    handle.removeAttribute("data-dragging");
    rail.style.background = "rgba(30, 120, 136, 0)";
    document.documentElement.style.cursor = "";
    document.documentElement.style.userSelect = "";
  });

  return handle;
}

function setPanelWidth(width, options = {}) {
  currentPanelWidth = clampPanelWidth(width);
  document.documentElement.style.setProperty(PANEL_WIDTH_VAR, `${currentPanelWidth}px`);
  updatePanelGeometry();
  if (options.persist !== false) {
    try {
      window.localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(currentPanelWidth));
    } catch {
      // Ignore storage failures on locked-down mail pages.
    }
  }
}

function readStoredPanelWidth() {
  try {
    return Number(window.localStorage.getItem(PANEL_WIDTH_STORAGE_KEY)) || DEFAULT_PANEL_WIDTH;
  } catch {
    return DEFAULT_PANEL_WIDTH;
  }
}

function clampPanelWidth(width) {
  const reservedHostWidth = window.innerWidth < 760 ? 0 : 320;
  const viewportMax = Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, window.innerWidth - reservedHostWidth));
  return Math.round(Math.min(Math.max(Number(width) || DEFAULT_PANEL_WIDTH, MIN_PANEL_WIDTH), viewportMax));
}

function updatePanelGeometry() {
  const root = document.getElementById(SMARTMAIL_ROOT_ID);
  const toggle = document.getElementById(SMARTMAIL_BUTTON_ID);
  if (root) {
    root.style.transform = isPanelOpen ? "translateX(0)" : `translateX(${currentPanelWidth}px)`;
  }
  if (toggle) {
    toggle.style.right = getPanelToggleRight();
    toggle.textContent = isPanelOpen ? "SmartMail" : "Open SmartMail";
    styleSmartMailToggle(toggle);
  }
  positionFallbackDarkModeToggle();
}

function getPanelToggleRight() {
  if (!isPanelOpen) {
    return "18px";
  }

  const renderedPanelWidth = Math.min(currentPanelWidth, window.innerWidth);
  if (renderedPanelWidth > window.innerWidth - 132) {
    return "18px";
  }

  return `${renderedPanelWidth + 12}px`;
}

function styleSmartMailToggle(toggle) {
  toggle.style.color = "#dce3eb";
  toggle.style.background = isPanelOpen ? "rgba(40, 127, 145, 0.72)" : "#287f91";
  toggle.style.boxShadow = isPanelOpen ? "0 8px 18px rgba(0, 0, 0, 0.22)" : "0 10px 24px rgba(40, 127, 145, 0.28)";
  toggle.style.opacity = isPanelOpen ? "0.78" : "1";
}

function ensureDarkModeStyle() {
  if (document.getElementById(DARK_MODE_STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = DARK_MODE_STYLE_ID;
  style.textContent = `
    html.${DARK_MODE_CLASS},
    html.${DARK_MODE_CLASS} body {
      background: #1e2329 !important;
      color: #f6f8fb !important;
      color-scheme: dark !important;
    }

    html.${DARK_MODE_CLASS} body,
    html.${DARK_MODE_CLASS} [role="main"],
    html.${DARK_MODE_CLASS} main,
    html.${DARK_MODE_CLASS} [role="region"] {
      scrollbar-color: #586675 #171a1f !important;
    }

    html.${DARK_MODE_CLASS} [role="main"],
    html.${DARK_MODE_CLASS} main,
    html.${DARK_MODE_CLASS} [role="region"] {
      background-color: #1e2329 !important;
      color: #f6f8fb !important;
    }

    html.${DARK_MODE_CLASS} header,
    html.${DARK_MODE_CLASS} [role="banner"],
    html.${DARK_MODE_CLASS} [class*="top" i],
    html.${DARK_MODE_CLASS} [class*="command" i],
    html.${DARK_MODE_CLASS} [class*="toolbar" i],
    html.${DARK_MODE_CLASS} [class*="tab" i],
    html.${DARK_MODE_CLASS} [class*="menu" i],
    html.${DARK_MODE_CLASS} [class*="ribbon" i],
    html.${DARK_MODE_CLASS} [class*="suite" i],
    html.${DARK_MODE_CLASS} [class*="o365" i],
    html.${DARK_MODE_CLASS} [id*="o365" i] {
      background-color: #1e2329 !important;
      color: #f6f8fb !important;
    }

    html.${DARK_MODE_CLASS} header *,
    html.${DARK_MODE_CLASS} [role="banner"] *,
    html.${DARK_MODE_CLASS} [class*="top" i] *,
    html.${DARK_MODE_CLASS} [class*="command" i] *,
    html.${DARK_MODE_CLASS} [class*="toolbar" i] *,
    html.${DARK_MODE_CLASS} [class*="ribbon" i] *,
    html.${DARK_MODE_CLASS} [class*="suite" i] *,
    html.${DARK_MODE_CLASS} [class*="o365" i] *,
    html.${DARK_MODE_CLASS} [id*="o365" i] * {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: white" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: white" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: #fff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background:#fff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: #fff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: #ffffff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background:#ffffff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: #ffffff" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: rgb(243, 242, 241)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: rgb(243, 242, 241)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: rgb(250, 249, 248)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: rgb(250, 249, 248)" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: #f3f2f1" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background:#f3f2f1" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: #f3f2f1" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background-color: #faf9f8" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background:#faf9f8" i],
    html.${DARK_MODE_CLASS} :where(div, section, main, header, nav, aside)[style*="background: #faf9f8" i] {
      background-color: #1e2329 !important;
      background-image: none !important;
      color: #f6f8fb !important;
    }

    html.${DARK_MODE_CLASS} [role="banner"] [role="presentation"],
    html.${DARK_MODE_CLASS} [role="banner"] [role="separator"],
    html.${DARK_MODE_CLASS} [class*="top" i] [role="presentation"],
    html.${DARK_MODE_CLASS} [class*="top" i] [role="separator"],
    html.${DARK_MODE_CLASS} [class*="command" i] [role="presentation"],
    html.${DARK_MODE_CLASS} [class*="command" i] [role="separator"],
    html.${DARK_MODE_CLASS} [class*="toolbar" i] [role="presentation"],
    html.${DARK_MODE_CLASS} [class*="toolbar" i] [role="separator"],
    html.${DARK_MODE_CLASS} [class*="ribbon" i] [role="presentation"],
    html.${DARK_MODE_CLASS} [class*="ribbon" i] [role="separator"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} body > [role="separator"],
    html.${DARK_MODE_CLASS} body > [role="presentation"],
    html.${DARK_MODE_CLASS} [role="separator"][aria-orientation="vertical"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} nav,
    html.${DARK_MODE_CLASS} aside,
    html.${DARK_MODE_CLASS} [role="navigation"],
    html.${DARK_MODE_CLASS} [role="complementary"],
    html.${DARK_MODE_CLASS} [class*="folder" i],
    html.${DARK_MODE_CLASS} [class*="navPane" i],
    html.${DARK_MODE_CLASS} [class*="leftPane" i] {
      background-color: #191d22 !important;
      color: #d7dce2 !important;
    }

    html.${DARK_MODE_CLASS} nav :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} aside :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} [role="navigation"] :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} [role="complementary"] :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} [class*="folder" i] :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} [class*="navPane" i] :where(div, section, ul, li),
    html.${DARK_MODE_CLASS} [class*="leftPane" i] :where(div, section, ul, li) {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} nav *,
    html.${DARK_MODE_CLASS} aside *,
    html.${DARK_MODE_CLASS} [role="navigation"] *,
    html.${DARK_MODE_CLASS} [role="complementary"] *,
    html.${DARK_MODE_CLASS} [role="tree"] * {
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"],
    html.${DARK_MODE_CLASS} [role="tree"],
    html.${DARK_MODE_CLASS} [role="grid"],
    html.${DARK_MODE_CLASS} [role="table"],
    html.${DARK_MODE_CLASS} [role="row"],
    html.${DARK_MODE_CLASS} [role="cell"],
    html.${DARK_MODE_CLASS} [role="option"],
    html.${DARK_MODE_CLASS} [role="listitem"] {
      background-color: ${MAIL_LIST_SURFACE} !important;
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      color: #ffffff !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS} {
      background-color: rgba(255, 255, 255, 0.055) !important;
      background-image: none !important;
      border-color: transparent !important;
      border-radius: 6px !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.035) !important;
      color: #ffffff !important;
      outline: none !important;
      overflow: visible !important;
      transition: background-color 80ms ease, color 80ms ease, box-shadow 80ms ease !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS}[style],
    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS}:hover,
    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS}:focus,
    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS}:focus-visible,
    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS}:focus-within {
      background-color: rgba(255, 255, 255, 0.055) !important;
      background-image: none !important;
      border-color: transparent !important;
      border-radius: 6px !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.035) !important;
      color: #ffffff !important;
      outline: none !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_SIDEBAR_HOVER_CLASS} * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      overflow: visible !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} nav [role="treeitem"],
    html.${DARK_MODE_CLASS} aside [role="treeitem"],
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"],
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"],
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"],
    html.${DARK_MODE_CLASS} nav a,
    html.${DARK_MODE_CLASS} aside a {
      background-color: transparent !important;
      background-image: none !important;
      border-color: #29313a !important;
      border-radius: 6px !important;
      box-shadow: none !important;
      min-height: 26px !important;
      outline: none !important;
      overflow: visible !important;
    }

    html.${DARK_MODE_CLASS} nav [aria-selected="true"],
    html.${DARK_MODE_CLASS} aside [aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="tree"] [aria-selected="true"],
    html.${DARK_MODE_CLASS} nav .selected,
    html.${DARK_MODE_CLASS} aside .selected,
    html.${DARK_MODE_CLASS} [role="navigation"] .selected,
    html.${DARK_MODE_CLASS} [role="complementary"] .selected {
      background-color: #252c33 !important;
      background-image: none !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} nav [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} aside [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} [role="tree"] [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} nav .selected *,
    html.${DARK_MODE_CLASS} aside .selected *,
    html.${DARK_MODE_CLASS} [role="navigation"] .selected *,
    html.${DARK_MODE_CLASS} [role="complementary"] .selected *,
    html.${DARK_MODE_CLASS} nav [role="treeitem"] *,
    html.${DARK_MODE_CLASS} aside [role="treeitem"] *,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"] *,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"] *,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"] * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      border-color: #303741 !important;
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"]:hover,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"]:hover,
    html.${DARK_MODE_CLASS} [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="row"][aria-selected]:hover,
    html.${DARK_MODE_CLASS} [role="listitem"]:hover,
    html.${DARK_MODE_CLASS} .lvItem:hover,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass:hover {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="listbox"] .selected,
    html.${DARK_MODE_CLASS} [role="option"][aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="row"][aria-selected="true"],
    html.${DARK_MODE_CLASS} .lvHighlightAllClass {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"] *,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"] *,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] *,
    html.${DARK_MODE_CLASS} [role="option"] > *,
    html.${DARK_MODE_CLASS} [role="row"][aria-selected] > *,
    html.${DARK_MODE_CLASS} [role="listitem"] > *,
    html.${DARK_MODE_CLASS} .lvItem > *,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass > *,
    html.${DARK_MODE_CLASS} [role="option"][aria-selected="true"] *,
    html.${DARK_MODE_CLASS} [role="row"][aria-selected="true"] *,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} [role="option"] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} [role="row"][aria-selected] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} [role="listitem"] :where(div, span, a, p),
    html.${DARK_MODE_CLASS} .lvItem :where(div, span, a, p),
    html.${DARK_MODE_CLASS} .lvHighlightAllClass :where(div, span, a, p) {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [style*="background-color: rgb(25, 29, 34)" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [style*="background: rgb(25, 29, 34)" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [style*="background-color: #191d22" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [style*="background:#191d22" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [style*="background: #191d22" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background-color: rgb(25, 29, 34)" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background: rgb(25, 29, 34)" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background-color: #191d22" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background:#191d22" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background: #191d22" i] {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"]:hover *,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"]:hover *,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"]:hover *,
    html.${DARK_MODE_CLASS} [role="option"]:hover *,
    html.${DARK_MODE_CLASS} [role="row"][aria-selected]:hover *,
    html.${DARK_MODE_CLASS} [role="listitem"]:hover *,
    html.${DARK_MODE_CLASS} .lvItem:hover *,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass:hover * {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [class*="reading" i],
    html.${DARK_MODE_CLASS} [class*="preview" i],
    html.${DARK_MODE_CLASS} [class*="body" i],
    html.${DARK_MODE_CLASS} [class*="content" i] {
      background-color: #1e2329 !important;
      color: #f7fafc !important;
    }

    html.${DARK_MODE_CLASS} [aria-label*="message body" i],
    html.${DARK_MODE_CLASS} [aria-label*="Message body" i],
    html.${DARK_MODE_CLASS} [class*="messageBody" i],
    html.${DARK_MODE_CLASS} [class*="message-body" i],
    html.${DARK_MODE_CLASS} [data-testid*="message-body" i],
    html.${DARK_MODE_CLASS} [data-testid*="messageBody" i],
    html.${DARK_MODE_CLASS} [role="document"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      color: #f7fafc !important;
    }

    html.${DARK_MODE_CLASS} [aria-label*="message body" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [aria-label*="Message body" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [class*="messageBody" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [class*="message-body" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [data-testid*="message-body" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [data-testid*="messageBody" i] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font),
    html.${DARK_MODE_CLASS} [role="document"] :where(div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font) {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} [aria-label*="message body" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [aria-label*="Message body" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [class*="messageBody" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [class*="message-body" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [data-testid*="message-body" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [data-testid*="messageBody" i] :where(img, picture, svg),
    html.${DARK_MODE_CLASS} [role="document"] :where(img, picture, svg) {
      background-color: transparent !important;
      background-image: revert !important;
      box-shadow: none !important;
      filter: none !important;
      mix-blend-mode: normal !important;
      opacity: 1 !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [class*="persona" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="avatar" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="profile" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="presence" i],
    html.${DARK_MODE_CLASS} [role="main"] [aria-label*="profile" i],
    html.${DARK_MODE_CLASS} [role="main"] [aria-label*="sender" i] [class*="image" i],
    html.${DARK_MODE_CLASS} [role="main"] [aria-label*="from" i] [class*="image" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="persona" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="avatar" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [class*="persona" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [class*="avatar" i],
    html.${DARK_MODE_CLASS} [data-testid*="persona" i],
    html.${DARK_MODE_CLASS} [data-testid*="avatar" i] {
      background-color: revert !important;
      background-image: revert !important;
      filter: none !important;
      mix-blend-mode: normal !important;
      opacity: 1 !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] img,
    html.${DARK_MODE_CLASS} [class*="reading" i] img,
    html.${DARK_MODE_CLASS} [class*="message" i] img,
    html.${DARK_MODE_CLASS} [class*="persona" i] img,
    html.${DARK_MODE_CLASS} [class*="avatar" i] img,
    html.${DARK_MODE_CLASS} [class*="profile" i] img,
    html.${DARK_MODE_CLASS} [data-testid*="persona" i] img,
    html.${DARK_MODE_CLASS} [data-testid*="avatar" i] img {
      background-color: transparent !important;
      background-image: revert !important;
      filter: none !important;
      mix-blend-mode: normal !important;
      opacity: 1 !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [class*="persona" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [role="main"] [class*="avatar" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [role="main"] [class*="profile" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="persona" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="avatar" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [data-testid*="persona" i] :where(svg, path, use),
    html.${DARK_MODE_CLASS} [data-testid*="avatar" i] :where(svg, path, use) {
      background-color: transparent !important;
      background-image: none !important;
      color: #ffffff !important;
      fill: currentColor !important;
      stroke: currentColor !important;
      filter: none !important;
      mix-blend-mode: normal !important;
      opacity: 1 !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [class*="sender" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="from" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="recipient" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="email" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="timestamp" i],
    html.${DARK_MODE_CLASS} [role="main"] [class*="date" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="sender" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [class*="from" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [class*="sender" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [class*="from" i],
    html.${DARK_MODE_CLASS} [data-testid*="messageHeader" i],
    html.${DARK_MODE_CLASS} [data-testid*="message-header" i],
    html.${DARK_MODE_CLASS} [data-testid*="sender" i],
    html.${DARK_MODE_CLASS} [data-testid*="from" i] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      filter: none !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [aria-label*="from" i],
    html.${DARK_MODE_CLASS} [role="main"] [aria-label*="sender" i],
    html.${DARK_MODE_CLASS} [role="main"] [title*="@"],
    html.${DARK_MODE_CLASS} [class*="reading" i] [aria-label*="from" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [aria-label*="sender" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [title*="@"],
    html.${DARK_MODE_CLASS} [data-testid*="messageHeader" i] :where(div, span, strong, a),
    html.${DARK_MODE_CLASS} [data-testid*="message-header" i] :where(div, span, strong, a) {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      border-color: transparent !important;
    }

    html.${DARK_MODE_CLASS} input,
    html.${DARK_MODE_CLASS} textarea,
    html.${DARK_MODE_CLASS} [contenteditable="true"],
    html.${DARK_MODE_CLASS} [role="textbox"] {
      background-color: #171a1f !important;
      color: #e7edf3 !important;
      border-color: #3a434d !important;
    }

    html.${DARK_MODE_CLASS} [role="search"],
    html.${DARK_MODE_CLASS} [role="searchbox"],
    html.${DARK_MODE_CLASS} [aria-label*="Search Mail" i],
    html.${DARK_MODE_CLASS} [title*="Search Mail" i],
    html.${DARK_MODE_CLASS} [placeholder*="Search Mail" i],
    html.${DARK_MODE_CLASS} input[type="search"],
    html.${DARK_MODE_CLASS} input[aria-label*="Search" i],
    html.${DARK_MODE_CLASS} input[placeholder*="Search" i],
    html.${DARK_MODE_CLASS} [role="textbox"][aria-label*="Search" i],
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[type="search"]),
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[aria-label*="Search" i]),
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[placeholder*="Search" i]),
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> [role="textbox"][aria-label*="Search" i]) {
      background-color: #171a1f !important;
      background-image: none !important;
      border-color: #3a434d !important;
      box-shadow: none !important;
      color: #e7edf3 !important;
      outline-color: #0078d4 !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [role="search"]:focus,
    html.${DARK_MODE_CLASS} [role="search"]:focus-within,
    html.${DARK_MODE_CLASS} [role="searchbox"]:focus,
    html.${DARK_MODE_CLASS} [role="searchbox"]:focus-within,
    html.${DARK_MODE_CLASS} [aria-label*="Search Mail" i]:focus,
    html.${DARK_MODE_CLASS} [aria-label*="Search Mail" i]:focus-within,
    html.${DARK_MODE_CLASS} input[type="search"]:focus,
    html.${DARK_MODE_CLASS} input[aria-label*="Search" i]:focus,
    html.${DARK_MODE_CLASS} input[placeholder*="Search" i]:focus,
    html.${DARK_MODE_CLASS} [role="textbox"][aria-label*="Search" i]:focus,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[type="search"]):focus-within,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[aria-label*="Search" i]):focus-within,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[placeholder*="Search" i]):focus-within,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> [role="textbox"][aria-label*="Search" i]):focus-within {
      background-color: #171a1f !important;
      background-image: none !important;
      border-color: #0078d4 !important;
      box-shadow: inset 0 0 0 1px #0078d4 !important;
      color: #ffffff !important;
      outline: none !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [role="search"] *,
    html.${DARK_MODE_CLASS} [role="searchbox"] *,
    html.${DARK_MODE_CLASS} [aria-label*="Search Mail" i] *,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[type="search"]) *,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[aria-label*="Search" i]) *,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> input[placeholder*="Search" i]) *,
    html.${DARK_MODE_CLASS} :where(div, form, span):has(> [role="textbox"][aria-label*="Search" i]) * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: rgb(250, 250, 250)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(250, 250, 250)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: rgb(248, 248, 248)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(248, 248, 248)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: rgb(245, 245, 245)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(245, 245, 245)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: rgb(244, 244, 244)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(244, 244, 244)" i],
    html.${DARK_MODE_CLASS} [style*="background-color:#fff" i],
    html.${DARK_MODE_CLASS} [style*="background:#fff" i],
    html.${DARK_MODE_CLASS} [style*="background-color: #fff" i],
    html.${DARK_MODE_CLASS} [style*="background: #fff" i],
    html.${DARK_MODE_CLASS} [style*="background-color:white" i],
    html.${DARK_MODE_CLASS} [style*="background:white" i] {
      background: #1e2329 !important;
      background-color: #1e2329 !important;
    }

    html.${DARK_MODE_CLASS} [style*="color: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [style*="color: rgb(32, 32, 32)" i],
    html.${DARK_MODE_CLASS} [style*="color: rgb(51, 51, 51)" i],
    html.${DARK_MODE_CLASS} [style*="color:#000" i],
    html.${DARK_MODE_CLASS} [style*="color: #000" i],
    html.${DARK_MODE_CLASS} [style*="color:#333" i],
    html.${DARK_MODE_CLASS} [style*="color: #333" i],
    html.${DARK_MODE_CLASS} [style*="color:black" i] {
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} a,
    html.${DARK_MODE_CLASS} button,
    html.${DARK_MODE_CLASS} [role="button"] {
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} [aria-selected="true"],
    html.${DARK_MODE_CLASS} .selected {
      background-color: #2b323a !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} .selected * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"],
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="listbox"] .selected {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} [style*="background-color: rgb(32, 64, 83)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(32, 64, 83)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: #204053" i],
    html.${DARK_MODE_CLASS} [style*="background:#204053" i],
    html.${DARK_MODE_CLASS} [style*="background: #204053" i] {
      background: #1e2329 !important;
      background-color: #1e2329 !important;
    }

    html.${DARK_MODE_CLASS} [style*="background-color: rgb(35, 39, 43)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(35, 39, 43)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: rgb(36, 40, 45)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(36, 40, 45)" i],
    html.${DARK_MODE_CLASS} [style*="background-color: #23272b" i],
    html.${DARK_MODE_CLASS} [style*="background: #23272b" i],
    html.${DARK_MODE_CLASS} [style*="background-color: #24282d" i],
    html.${DARK_MODE_CLASS} [style*="background: #24282d" i] {
      background: #1e2329 !important;
      background-color: #1e2329 !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"] [style*="background" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"] [style*="background" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] [style*="background" i],
    html.${DARK_MODE_CLASS} [role="option"] [style*="background" i],
    html.${DARK_MODE_CLASS} [role="row"][aria-selected] [style*="background" i],
    html.${DARK_MODE_CLASS} [role="listitem"] [style*="background" i],
    html.${DARK_MODE_CLASS} .lvItem [style*="background" i],
    html.${DARK_MODE_CLASS} .lvHighlightAllClass [style*="background" i] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [class*="unread" i],
    html.${DARK_MODE_CLASS} strong,
    html.${DARK_MODE_CLASS} b {
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} h1,
    html.${DARK_MODE_CLASS} h2,
    html.${DARK_MODE_CLASS} h3,
    html.${DARK_MODE_CLASS} h4,
    html.${DARK_MODE_CLASS} [role="heading"],
    html.${DARK_MODE_CLASS} [aria-level],
    html.${DARK_MODE_CLASS} [class*="subject" i],
    html.${DARK_MODE_CLASS} [class*="title" i],
    html.${DARK_MODE_CLASS} [class*="caption" i],
    html.${DARK_MODE_CLASS} [class*="sender" i],
    html.${DARK_MODE_CLASS} [class*="from" i],
    html.${DARK_MODE_CLASS} [class*="recipient" i],
    html.${DARK_MODE_CLASS} [class*="email" i],
    html.${DARK_MODE_CLASS} [class*="inbox" i] {
      background-color: transparent !important;
      background-image: none !important;
      color: #f6f8fb !important;
    }

    html.${DARK_MODE_CLASS} h1 *,
    html.${DARK_MODE_CLASS} h2 *,
    html.${DARK_MODE_CLASS} h3 *,
    html.${DARK_MODE_CLASS} h4 *,
    html.${DARK_MODE_CLASS} [role="heading"] *,
    html.${DARK_MODE_CLASS} [aria-level] *,
    html.${DARK_MODE_CLASS} [class*="subject" i] *,
    html.${DARK_MODE_CLASS} [class*="title" i] *,
    html.${DARK_MODE_CLASS} [class*="caption" i] *,
    html.${DARK_MODE_CLASS} [class*="sender" i] *,
    html.${DARK_MODE_CLASS} [class*="from" i] *,
    html.${DARK_MODE_CLASS} [class*="recipient" i] *,
    html.${DARK_MODE_CLASS} [class*="email" i] *,
    html.${DARK_MODE_CLASS} [class*="inbox" i] * {
      background-color: transparent !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] span:not([role="button"]),
    html.${DARK_MODE_CLASS} [role="main"] a:not([role="button"]),
    html.${DARK_MODE_CLASS} [class*="reading" i] span:not([role="button"]),
    html.${DARK_MODE_CLASS} [class*="reading" i] a:not([role="button"]),
    html.${DARK_MODE_CLASS} [class*="message" i] span:not([role="button"]),
    html.${DARK_MODE_CLASS} [class*="message" i] a:not([role="button"]) {
      background-color: transparent !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: rgb(16, 19, 23)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: rgb(16, 19, 23)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: #101317" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: #101317" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: rgb(23, 26, 31)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: rgb(23, 26, 31)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: #171a1f" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: #171a1f" i] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color: black" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background: black" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background-color:#000" i],
    html.${DARK_MODE_CLASS} [role="main"] [style*="background:#000" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [style*="background-color: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [class*="reading" i] [style*="background: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [style*="background-color: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [class*="message" i] [style*="background: rgb(0, 0, 0)" i] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      filter: none !important;
    }

    html.${DARK_MODE_CLASS} [role="separator"][aria-orientation="vertical"][style*="width" i],
    html.${DARK_MODE_CLASS} [role="presentation"][style*="width: 1px" i],
    html.${DARK_MODE_CLASS} [role="presentation"][style*="width: 2px" i],
    html.${DARK_MODE_CLASS} [role="presentation"][style*="width: 4px" i],
    html.${DARK_MODE_CLASS} [role="presentation"][style*="width: 8px" i],
    html.${DARK_MODE_CLASS} [class*="divider" i][style*="width" i],
    html.${DARK_MODE_CLASS} [class*="splitter" i][style*="width" i],
    html.${DARK_MODE_CLASS} [class*="gutter" i][style*="width" i],
    html.${DARK_MODE_CLASS} [class*="resizer" i][style*="width" i],
    html.${DARK_MODE_CLASS} [class*="separator" i][style*="width" i] {
      background-color: transparent !important;
      background-image: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} nav [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} nav [role="treeitem"]:focus,
    html.${DARK_MODE_CLASS} nav [role="treeitem"]:focus-visible,
    html.${DARK_MODE_CLASS} nav [role="treeitem"]:focus-within,
    html.${DARK_MODE_CLASS} nav [role="option"]:hover,
    html.${DARK_MODE_CLASS} nav [role="option"]:focus,
    html.${DARK_MODE_CLASS} nav [role="option"]:focus-visible,
    html.${DARK_MODE_CLASS} nav [role="option"]:focus-within,
    html.${DARK_MODE_CLASS} nav [role="button"]:hover,
    html.${DARK_MODE_CLASS} nav [role="button"]:focus,
    html.${DARK_MODE_CLASS} nav [role="button"]:focus-visible,
    html.${DARK_MODE_CLASS} nav [role="button"]:focus-within,
    html.${DARK_MODE_CLASS} nav a:hover,
    html.${DARK_MODE_CLASS} nav a:focus,
    html.${DARK_MODE_CLASS} nav a:focus-visible,
    html.${DARK_MODE_CLASS} aside [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} aside [role="treeitem"]:focus,
    html.${DARK_MODE_CLASS} aside [role="treeitem"]:focus-visible,
    html.${DARK_MODE_CLASS} aside [role="treeitem"]:focus-within,
    html.${DARK_MODE_CLASS} aside [role="option"]:hover,
    html.${DARK_MODE_CLASS} aside [role="option"]:focus,
    html.${DARK_MODE_CLASS} aside [role="option"]:focus-visible,
    html.${DARK_MODE_CLASS} aside [role="option"]:focus-within,
    html.${DARK_MODE_CLASS} aside [role="button"]:hover,
    html.${DARK_MODE_CLASS} aside [role="button"]:focus,
    html.${DARK_MODE_CLASS} aside [role="button"]:focus-visible,
    html.${DARK_MODE_CLASS} aside [role="button"]:focus-within,
    html.${DARK_MODE_CLASS} aside a:hover,
    html.${DARK_MODE_CLASS} aside a:focus,
    html.${DARK_MODE_CLASS} aside a:focus-visible,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"]:focus,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"]:focus-within,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="option"]:focus,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="option"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="option"]:focus-within,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="button"]:hover,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="button"]:focus,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="button"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="button"]:focus-within,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"]:focus,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"]:focus-within,
    html.${DARK_MODE_CLASS} [role="tree"] [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="tree"] [role="option"]:focus,
    html.${DARK_MODE_CLASS} [role="tree"] [role="option"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="tree"] [role="option"]:focus-within,
    html.${DARK_MODE_CLASS} [role="tree"] [role="button"]:hover,
    html.${DARK_MODE_CLASS} [role="tree"] [role="button"]:focus,
    html.${DARK_MODE_CLASS} [role="tree"] [role="button"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="tree"] [role="button"]:focus-within,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"]:focus,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"]:focus-within,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="option"]:focus,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="option"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="option"]:focus-within,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="button"]:hover,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="button"]:focus,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="button"]:focus-visible,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="button"]:focus-within {
      background-color: rgba(255, 255, 255, 0.055) !important;
      background-image: none !important;
      border-color: transparent !important;
      border-radius: 6px !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.035) !important;
      color: #ffffff !important;
      outline: none !important;
      overflow: visible !important;
      transition: background-color 80ms ease, color 80ms ease, box-shadow 80ms ease !important;
    }

    html.${DARK_MODE_CLASS} nav [aria-label]:hover,
    html.${DARK_MODE_CLASS} nav [aria-label]:focus,
    html.${DARK_MODE_CLASS} nav [aria-label]:focus-visible,
    html.${DARK_MODE_CLASS} nav [aria-label]:focus-within,
    html.${DARK_MODE_CLASS} aside [aria-label]:hover,
    html.${DARK_MODE_CLASS} aside [aria-label]:focus,
    html.${DARK_MODE_CLASS} aside [aria-label]:focus-visible,
    html.${DARK_MODE_CLASS} aside [aria-label]:focus-within,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-label]:hover,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-label]:focus,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-label]:focus-visible,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-label]:focus-within,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-label]:hover,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-label]:focus,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-label]:focus-visible,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-label]:focus-within {
      background-color: rgba(255, 255, 255, 0.055) !important;
      background-image: none !important;
      border-radius: 6px !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.035) !important;
      color: #ffffff !important;
      outline: none !important;
      overflow: visible !important;
      transition: background-color 80ms ease, color 80ms ease, box-shadow 80ms ease !important;
    }

    html.${DARK_MODE_CLASS} nav [role="treeitem"]:hover *,
    html.${DARK_MODE_CLASS} nav [role="option"]:hover *,
    html.${DARK_MODE_CLASS} nav [role="button"]:hover *,
    html.${DARK_MODE_CLASS} nav a:hover *,
    html.${DARK_MODE_CLASS} aside [role="treeitem"]:hover *,
    html.${DARK_MODE_CLASS} aside [role="option"]:hover *,
    html.${DARK_MODE_CLASS} aside [role="button"]:hover *,
    html.${DARK_MODE_CLASS} aside a:hover *,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="treeitem"]:hover *,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="option"]:hover *,
    html.${DARK_MODE_CLASS} [role="navigation"] [role="button"]:hover *,
    html.${DARK_MODE_CLASS} [role="tree"] [role="treeitem"]:hover *,
    html.${DARK_MODE_CLASS} [role="tree"] [role="option"]:hover *,
    html.${DARK_MODE_CLASS} [role="tree"] [role="button"]:hover *,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="treeitem"]:hover *,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="option"]:hover *,
    html.${DARK_MODE_CLASS} [role="complementary"] [role="button"]:hover * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} nav [aria-label]:hover *,
    html.${DARK_MODE_CLASS} aside [aria-label]:hover *,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-label]:hover *,
    html.${DARK_MODE_CLASS} [role="complementary"] [aria-label]:hover * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      overflow: visible !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS},
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS}[style] {
      background-color: ${MAIL_LIST_SURFACE} !important;
      background-image: none !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} *,
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} *[style] {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      transition: none !important;
    }

    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} button,
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} [role="button"],
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} [role="checkbox"],
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} input[type="checkbox"],
    html.${DARK_MODE_CLASS} .${DARK_MODE_HOVER_ROW_CLASS} [aria-checked] {
      background-color: transparent !important;
      background-image: none !important;
      border-color: #56606a !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="toolbar"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="group"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="menu"],
    html.${DARK_MODE_CLASS} [role="listbox"] [role="button"],
    html.${DARK_MODE_CLASS} [role="listbox"] button,
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-label*="delete" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-label*="unread" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-label*="read" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-label*="flag" i],
    html.${DARK_MODE_CLASS} [role="listbox"] [aria-label*="pin" i],
    html.${DARK_MODE_CLASS} [role="option"] [role="toolbar"],
    html.${DARK_MODE_CLASS} [role="option"] [role="group"],
    html.${DARK_MODE_CLASS} [role="option"] [role="menu"],
    html.${DARK_MODE_CLASS} [role="option"] [role="button"],
    html.${DARK_MODE_CLASS} [role="option"] button,
    html.${DARK_MODE_CLASS} [role="option"] [aria-label*="delete" i],
    html.${DARK_MODE_CLASS} [role="option"] [aria-label*="unread" i],
    html.${DARK_MODE_CLASS} [role="option"] [aria-label*="read" i],
    html.${DARK_MODE_CLASS} [role="option"] [aria-label*="flag" i],
    html.${DARK_MODE_CLASS} [role="option"] [aria-label*="pin" i],
    html.${DARK_MODE_CLASS} [class*="quick" i],
    html.${DARK_MODE_CLASS} [class*="hoverAction" i],
    html.${DARK_MODE_CLASS} [class*="mailAction" i],
    html.${DARK_MODE_CLASS} [class*="surface" i] [role="button"] {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] svg,
    html.${DARK_MODE_CLASS} [role="option"] svg,
    html.${DARK_MODE_CLASS} [role="listbox"] i,
    html.${DARK_MODE_CLASS} [role="option"] i {
      background-color: transparent !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} button[aria-label*="filter" i],
    html.${DARK_MODE_CLASS} [role="button"][aria-label*="filter" i],
    html.${DARK_MODE_CLASS} button[title*="filter" i],
    html.${DARK_MODE_CLASS} [role="button"][title*="filter" i],
    html.${DARK_MODE_CLASS} [class*="filter" i] button,
    html.${DARK_MODE_CLASS} button[class*="filter" i],
    html.${DARK_MODE_CLASS} [role="button"][class*="filter" i],
    html.${DARK_MODE_CLASS} [aria-haspopup="true"][aria-label*="filter" i],
    html.${DARK_MODE_CLASS} [aria-haspopup="true"][title*="filter" i],
    html.${DARK_MODE_CLASS} [aria-expanded][aria-label*="filter" i],
    html.${DARK_MODE_CLASS} [aria-expanded][title*="filter" i] {
      background-color: #20252b !important;
      background-image: none !important;
      border-color: #3a434d !important;
      color: #f6f8fb !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} #primaryContainer,
    html.${DARK_MODE_CLASS} [id*="container" i],
    html.${DARK_MODE_CLASS} [class*="innerContainer" i] {
      border-color: #3a434d !important;
    }

    html.${DARK_MODE_CLASS} [style*="border-top: solid #" i],
    html.${DARK_MODE_CLASS} [style*="border-top:1.0pt solid" i],
    html.${DARK_MODE_CLASS} [style*="border-bottom: solid #" i] {
      border-top-color: rgba(255, 255, 255, 0.1) !important;
      border-bottom-color: rgba(255, 255, 255, 0.1) !important;
    }

    html.${DARK_MODE_CLASS} [class*="command" i] span[style*="color:" i],
    html.${DARK_MODE_CLASS} [class*="toolbar" i] span[style*="color:" i],
    html.${DARK_MODE_CLASS} [class*="ribbon" i] span[style*="color:" i],
    html.${DARK_MODE_CLASS} [role="toolbar"] span[style*="color:" i],
    html.${DARK_MODE_CLASS} [class*="command" i] div[style*="width: 1px" i],
    html.${DARK_MODE_CLASS} [class*="toolbar" i] div[style*="width: 1px" i],
    html.${DARK_MODE_CLASS} [class*="ribbon" i] div[style*="width: 1px" i],
    html.${DARK_MODE_CLASS} [role="toolbar"] div[style*="width: 1px" i] {
      border-color: rgba(255, 255, 255, 0.1) !important;
    }

    html.${DARK_MODE_CLASS} [class*="command" i] > span,
    html.${DARK_MODE_CLASS} [class*="toolbar" i] > span,
    html.${DARK_MODE_CLASS} [class*="ribbon" i] > span,
    html.${DARK_MODE_CLASS} [role="toolbar"] > span {
      color: rgba(255, 255, 255, 0.1) !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"] a,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="option"] span,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"] a,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="row"] span,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] a,
    html.${DARK_MODE_CLASS} [role="listbox"] [role="listitem"] span {
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} nav [aria-selected="true"] span,
    html.${DARK_MODE_CLASS} nav .is-selected span,
    html.${DARK_MODE_CLASS} aside [aria-selected="true"] span,
    html.${DARK_MODE_CLASS} aside .is-selected span,
    html.${DARK_MODE_CLASS} [role="navigation"] [aria-selected="true"] span,
    html.${DARK_MODE_CLASS} [role="navigation"] .is-selected span,
    html.${DARK_MODE_CLASS} [role="tree"] [aria-selected="true"] span,
    html.${DARK_MODE_CLASS} [role="tree"] .is-selected span {
      color: #f7fafc !important;
    }

    html.${DARK_MODE_CLASS} #${SMARTMAIL_ROOT_ID},
    html.${DARK_MODE_CLASS} #${SMARTMAIL_ROOT_ID} *,
    html.${DARK_MODE_CLASS} #${SMARTMAIL_BUTTON_ID},
    html.${DARK_MODE_CLASS} #${DARK_MODE_BUTTON_ID},
    html.${DARK_MODE_CLASS} #${DARK_MODE_BUTTON_ID} * {
      color-scheme: light !important;
    }
  `;
  document.documentElement.append(style);
}

function ensureDarkModeToggle() {
  if (document.getElementById(DARK_MODE_BUTTON_ID)) {
    positionFallbackDarkModeToggle();
    return;
  }

  const button = document.createElement("button");
  button.id = DARK_MODE_BUTTON_ID;
  button.type = "button";
  button.setAttribute("aria-label", "Toggle dark mode");
  button.title = "Toggle dark mode";
  button.style.display = "inline-flex";
  button.style.alignItems = "center";
  button.style.justifyContent = "space-between";
  button.style.gap = "6px";
  button.style.width = "76px";
  button.style.height = "24px";
  button.style.padding = "2px 4px 2px 9px";
  button.style.border = "1px solid rgba(120, 126, 134, 0.72)";
  button.style.borderRadius = "999px";
  button.style.background = "#171a1f";
  button.style.boxShadow = "0 1px 4px rgba(0, 0, 0, 0.35)";
  button.style.cursor = "pointer";
  button.style.zIndex = "2147483645";
  button.style.transition = "background 160ms ease, border-color 160ms ease";
  button.style.position = "fixed";
  button.style.top = "5px";
  button.style.boxSizing = "border-box";

  const label = document.createElement("span");
  label.textContent = "Dark";
  label.style.font = "700 11px Inter, Segoe UI, sans-serif";
  label.style.lineHeight = "1";
  label.style.color = "#e8eaed";
  label.style.pointerEvents = "none";

  const knob = document.createElement("span");
  knob.dataset.role = "knob";
  knob.setAttribute("aria-hidden", "true");
  knob.style.width = "18px";
  knob.style.height = "18px";
  knob.style.flex = "0 0 18px";
  knob.style.borderRadius = "50%";
  knob.style.background = "#cfd3da";
  knob.style.transform = "translateX(0)";
  knob.style.transition = "transform 160ms ease, background 160ms ease";
  button.append(label, knob);

  button.addEventListener("click", () => {
    const next = !document.documentElement.classList.contains(DARK_MODE_CLASS);
    setDarkMode(next);
  });

  document.documentElement.append(button);
  positionFallbackDarkModeToggle();
  updateDarkModeToggle();
}

function findNotificationAnchor() {
  const selectors = [
    "[aria-label*='notification' i]",
    "[title*='notification' i]",
    "[aria-label*='bell' i]",
    "[title*='bell' i]",
    "button[name*='notification' i]",
    "[data-icon-name*='Ringer' i]",
    "[data-icon-name*='Notifications' i]",
    "[class*='Ringer' i]",
    "[class*='notification' i]"
  ];

  return selectors
    .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
    .map((node) => node.closest("button, [role='button']") || node)
    .find((node) => isVisiblePageControl(node)) || null;
}

function isVisiblePageControl(node) {
  if (!(node instanceof Element) || node.closest(`#${SMARTMAIL_ROOT_ID}`) || node.id === DARK_MODE_BUTTON_ID) {
    return false;
  }

  const rect = node.getBoundingClientRect();
  const style = window.getComputedStyle(node);
  const pageRightEdge = isPanelOpen ? window.innerWidth - currentPanelWidth : window.innerWidth;
  return rect.width > 8
    && rect.height > 8
    && rect.left >= 0
    && rect.top >= 0
    && rect.top <= 72
    && rect.right <= pageRightEdge + 8
    && style.display !== "none"
    && style.visibility !== "hidden"
    && Number(style.opacity || "1") > 0;
}

function positionFallbackDarkModeToggle() {
  const button = document.getElementById(DARK_MODE_BUTTON_ID);
  if (!button) {
    return;
  }

  const pageRightEdge = isPanelOpen ? window.innerWidth - currentPanelWidth : window.innerWidth;
  const anchor = findNotificationAnchor();
  if (anchor) {
    const rect = anchor.getBoundingClientRect();
    const buttonWidth = 76;
    const left = Math.min(Math.max(rect.left - buttonWidth - 10, 8), Math.max(pageRightEdge - buttonWidth - 8, 8));
    button.style.left = `${left}px`;
    button.style.right = "auto";
    button.style.top = `${Math.max(rect.top + rect.height / 2 - 12, 3)}px`;
    return;
  }

  button.style.left = "auto";
  button.style.right = isPanelOpen ? `${currentPanelWidth + 118}px` : "118px";
  button.style.top = "5px";
}

function applyStoredDarkMode() {
  setDarkMode(readStoredDarkMode(), { persist: false });
}

function setDarkMode(enabled, options = {}) {
  document.documentElement.classList.toggle(DARK_MODE_CLASS, enabled);
  if (enabled) {
    scheduleDarkModeSurfaceFixes({ immediate: true, followUps: true });
  } else {
    window.clearTimeout(darkModeFixTimer);
    window.clearTimeout(darkModeScrollFixTimer);
    setDarkModeHoverRow(null);
    setDarkModeSidebarHoverRow(null);
    clearDarkModeSurfaceFixes();
  }
  if (options.persist !== false) {
    try {
      window.localStorage.setItem(DARK_MODE_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage failures on locked-down mail pages.
    }
  }
  updateDarkModeToggle();
  postDarkModeToPanel(enabled);
}

function scheduleDarkModeSurfaceFixes(options = {}) {
  if (!document.documentElement.classList.contains(DARK_MODE_CLASS)) {
    return;
  }

  const immediate = options.immediate === true;
  const followUps = options.followUps === true;
  const delay = Number.isFinite(options.delay) ? options.delay : 80;
  window.clearTimeout(darkModeFixTimer);

  if (immediate) {
    applyDarkModeSurfaceFixes();
    window.requestAnimationFrame(() => {
      if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
        applyDarkModeSurfaceFixes();
      }
    });
  }

  darkModeFixTimer = window.setTimeout(() => {
    if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
      applyDarkModeSurfaceFixes();
    }
  }, delay);

  if (followUps) {
    window.setTimeout(() => {
      if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
        applyDarkModeSurfaceFixes();
      }
    }, 220);
    window.setTimeout(() => {
      if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
        applyDarkModeSurfaceFixes();
      }
    }, 420);
  }
}

function scheduleDarkModeScrollSurfaceFixes(event) {
  if (!document.documentElement.classList.contains(DARK_MODE_CLASS)) {
    return;
  }

  const isReadingPaneScroll = isReadingPaneScrollTarget(event?.target);
  if (darkModeScrollFrame) {
    window.cancelAnimationFrame(darkModeScrollFrame);
  }
  window.clearTimeout(darkModeScrollFixTimer);
  darkModeScrollFrame = window.requestAnimationFrame(() => {
    darkModeScrollFrame = 0;
    if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
      applyDarkModeSurfaceFixes();
    }
  });
  if (isReadingPaneScroll) {
    window.setTimeout(() => {
      if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
        applyDarkModeSurfaceFixes();
      }
    }, 36);
    window.setTimeout(() => {
      if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
        applyDarkModeSurfaceFixes();
      }
    }, 140);
  }
  darkModeScrollFixTimer = window.setTimeout(() => {
    if (document.documentElement.classList.contains(DARK_MODE_CLASS)) {
      applyDarkModeSurfaceFixes();
    }
  }, isReadingPaneScroll ? 220 : 90);
}

function postDarkModeToPanel(enabled) {
  const frame = document.getElementById(SMARTMAIL_FRAME_ID);
  if (!(frame instanceof HTMLIFrameElement) || !frame.contentWindow) {
    return;
  }

  frame.contentWindow.postMessage(
    {
      type: "GUC_SMARTMAIL_DARK_MODE",
      enabled
    },
    "*"
  );
}

function applyDarkModeSurfaceFixes() {
  if (isApplyingDarkModeFixes) {
    return;
  }

  isApplyingDarkModeFixes = true;
  const pageRightEdge = isPanelOpen ? window.innerWidth - currentPanelWidth : window.innerWidth;
  const elements = collectDarkModePatchCandidates();
  darkModeLastFullFixAt = Date.now();

  try {
    for (const element of elements) {
      if (!(element instanceof HTMLElement) || shouldSkipDarkModeElement(element)) {
        continue;
      }

      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || rect.left >= pageRightEdge) {
        continue;
      }

      const style = window.getComputedStyle(element);
      const background = style.backgroundColor;
      const color = style.color;
      const borderColor = style.borderColor;
      const hasLightBackground = isLightRgb(background);
      const hasPaleBackground = isPaleRgb(background);
      const hasMailBlueBackground = isMailBlueRgb(background) && shouldNeutralizeMailBlue(rect);
      const hasMismatchedMailListBackground = isMismatchedMailListSurfaceRgb(background) && isInsideMailListRow(element);
      const hasReadingPaneRaisedBackground = isRaisedDarkRgb(background) && shouldFlattenReadingPaneSurface(rect);
      const hasTopStripRaisedBackground = isRaisedDarkRgb(background) && shouldFlattenTopStripSurface(rect);
      const isCompactTextSurface = isCompactTextElement(element, rect);
      const isFilterControlSurface = isFilterControlElement(element, rect);
      const isMailListActionSurface = isMailListActionElement(element, rect);
      const isInboxHeaderSurface = isInboxListHeaderSurface(element, rect);
      const isSearchSurface = isSearchSurfaceElement(element, rect);
      const isSidebarRowSurface = isSidebarNavigationRow(element, rect);
      const isNestedRowSurface = isNestedMailRowSurface(element, rect);
      const isMailListBandSurface = isMailListTextBandSurface(element, rect);
      const isMailSubjectTextChipSurface = isMailSubjectTextChip(element, rect);
      const isOpenMessageHeaderChipSurface = isOpenMessageHeaderTextChip(element, rect);
      const isOpenMessageSenderMetaSurface = isOpenMessageSenderMetaElement(element, rect);
      const isOpenMessageAvatarSurface = isOpenMessageAvatarElement(element, rect);
      const isOpenMessageHeaderArtifactSurface = isOpenMessageHeaderArtifactElement(element, rect);
      const isOpenMessageBodySurface = isOpenMessageBodySurfaceElement(element, rect);
      const isMiddleColumnGutterSurface = isMiddleColumnGutterElement(element, rect, pageRightEdge);
      const isTopCommandSpacerSurface = isTopCommandSpacerElement(element, rect);
      const isForcedTopStripSurface = shouldForceTopStripSurface(element, rect);
      const isForcedReadingPaneSurface = shouldForceReadingPaneSurface(element, rect);
      const hasDarkText = isDarkRgb(color);
      const hasLightBorder = isLightRgb(borderColor);
      const isPatched = element.hasAttribute(DARK_MODE_PATCHED_ATTR);
      if (isInboxHeaderSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", INBOX_HEADER_SURFACE, "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isSearchSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "#171a1f", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("border-color", element.matches(":focus, :focus-within") ? "#0078d4" : "#3a434d", "important");
        element.style.setProperty("box-shadow", element.matches(":focus, :focus-within") ? "inset 0 0 0 1px #0078d4" : "none", "important");
        element.style.setProperty("color", "#e7edf3", "important");
        element.style.setProperty("outline", "none", "important");
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isMailSubjectTextChipSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
        if (hasDarkText) {
          element.style.setProperty("color", "#f7fafc", "important");
        } else {
          element.style.setProperty("color", "inherit", "important");
        }
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isOpenMessageHeaderChipSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
        if (hasDarkText) {
          element.style.setProperty("color", "#f7fafc", "important");
        }
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isOpenMessageAvatarSurface) {
        rememberDarkModeOriginals(element);
        if (element.matches("img, picture") || element.querySelector("img, picture")) {
          element.style.setProperty("background-color", "transparent", "important");
          element.style.setProperty("background-image", "revert", "important");
        } else {
          element.style.setProperty("background-color", "#287f91", "important");
          element.style.setProperty("background-image", "none", "important");
          element.style.setProperty("border", "1px solid rgba(102, 198, 212, 0.42)", "important");
          element.style.setProperty("color", "#ffffff", "important");
          repairAvatarGlyph(element);
        }
        element.style.setProperty("filter", "none", "important");
        element.style.setProperty("mix-blend-mode", "normal", "important");
        element.style.setProperty("opacity", "1", "important");
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isOpenMessageSenderMetaSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("filter", "none", "important");
        if (hasDarkText) {
          element.style.setProperty("color", "#f7fafc", "important");
        }
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isOpenMessageHeaderArtifactSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
        element.style.setProperty("filter", "none", "important");
        if (hasDarkText) {
          element.style.setProperty("color", "#f7fafc", "important");
        }
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isOpenMessageBodySurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
        element.style.setProperty("filter", "none", "important");
        element.style.setProperty("mix-blend-mode", "normal", "important");
        if (hasDarkText) {
          element.style.setProperty("color", "#f7fafc", "important");
        }
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isMiddleColumnGutterSurface) {
        rememberDarkModeOriginals(element);
        element.style.setProperty("width", "0px", "important");
        element.style.setProperty("min-width", "0px", "important");
        element.style.setProperty("max-width", "0px", "important");
        element.style.setProperty("flex-basis", "0px", "important");
        element.style.setProperty("margin", "0px", "important");
        element.style.setProperty("padding", "0px", "important");
        element.style.setProperty("border", "0", "important");
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("overflow", "hidden", "important");
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      if (isMailListBandSurface) {
        rememberDarkModeOriginals(element);
        normalizeMailListBandContainer(element);
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
        element.style.setProperty("color", "inherit", "important");
        element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
        continue;
      }

      const hasPatchableBackground = !isCompactTextSurface
        && !isNestedRowSurface
        && (hasLightBackground || hasPaleBackground || hasMailBlueBackground || hasMismatchedMailListBackground || hasReadingPaneRaisedBackground || hasTopStripRaisedBackground || isForcedTopStripSurface || isForcedReadingPaneSurface || isFilterControlSurface || isMailListActionSurface || isInboxHeaderSurface || isSidebarRowSurface || isTopCommandSpacerSurface || isPatched);
      const compactTextNeedsPatch = isCompactTextSurface
        && (hasLightBackground || hasPaleBackground || hasMailBlueBackground || hasReadingPaneRaisedBackground || hasTopStripRaisedBackground || hasDarkText || hasLightBorder || isPatched);

      if (!hasPatchableBackground && !compactTextNeedsPatch && !hasDarkText && !hasLightBorder && !isPatched) {
        continue;
      }

      rememberDarkModeOriginals(element);
      if (isMailListActionSurface) {
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
      } else if (isSidebarRowSurface) {
        element.style.setProperty("background-color", sidebarSurfaceForElement(element), "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
      } else if (isNestedRowSurface) {
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
        element.style.setProperty("border-color", "transparent", "important");
      } else if (isTopCommandSpacerSurface) {
        element.style.setProperty("background-color", "transparent", "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
      } else if (isFilterControlSurface) {
        element.style.setProperty("background-color", "#20252b", "important");
        element.style.setProperty("background-image", "none", "important");
      } else if (hasMismatchedMailListBackground) {
        element.style.setProperty("background-color", MAIL_LIST_SURFACE, "important");
        element.style.setProperty("background-image", "none", "important");
        element.style.setProperty("box-shadow", "none", "important");
      } else if (compactTextNeedsPatch) {
        element.style.setProperty("background-color", "transparent", "important");
        if (style.backgroundImage !== "none") {
          element.style.setProperty("background-image", "none", "important");
        }
      } else if (hasPatchableBackground) {
        element.style.setProperty("background-color", darkSurfaceForRect(rect), "important");
        if (style.backgroundImage !== "none") {
          element.style.setProperty("background-image", "none", "important");
        }
      }
      if (hasDarkText) {
        element.style.setProperty("color", "#f7fafc", "important");
      }
      if (hasLightBorder) {
        element.style.setProperty("border-color", "#3a434d", "important");
      }
      element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }
    normalizeMailListRowSurfaces(pageRightEdge);
    normalizeSidebarNavigationRows(pageRightEdge);
    normalizeOpenMessageBodySurfaces(pageRightEdge);
  } finally {
    isApplyingDarkModeFixes = false;
  }
}

function repairAvatarGlyph(element) {
  for (const glyph of element.querySelectorAll("svg, path, use")) {
    if (!(glyph instanceof SVGElement)) {
      continue;
    }

    glyph.style.setProperty("background-color", "transparent", "important");
    glyph.style.setProperty("background-image", "none", "important");
    glyph.style.setProperty("color", "#ffffff", "important");
    glyph.style.setProperty("fill", "currentColor", "important");
    glyph.style.setProperty("stroke", "currentColor", "important");
    glyph.style.setProperty("filter", "none", "important");
    glyph.style.setProperty("mix-blend-mode", "normal", "important");
    glyph.style.setProperty("opacity", "1", "important");
  }
}

function collectDarkModePatchCandidates() {
  const selectors = [
    "body",
    "[role='main']",
    "main",
    "header",
    "[role='banner']",
    "nav",
    "aside",
    "[role='navigation']",
    "[role='complementary']",
    "[role='tree']",
    "[role='listbox']",
    "[role='grid']",
    "[role='table']",
    MAIL_LIST_ROW_SELECTOR,
    "[aria-label*='Inbox' i]",
    "[aria-label*='Search Mail' i]",
    "[title*='Search Mail' i]",
    "[placeholder*='Search Mail' i]",
    "[aria-label*='reading pane' i]",
    "[aria-label*='message body' i]",
    "[aria-label*='Message body' i]",
    "[role='document']",
    "[class*='top' i]",
    "[class*='command' i]",
    "[class*='toolbar' i]",
    "[class*='folder' i]",
    "[class*='navPane' i]",
    "[class*='leftPane' i]",
    "[class*='reading' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[class*='persona' i]",
    "[class*='avatar' i]",
    "[class*='profile' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]",
    "[data-testid*='messageHeader' i]",
    "[data-testid*='message-header' i]",
    `[${DARK_MODE_PATCHED_ATTR}]`
  ].join(", ");

  const seen = new Set();
  const candidates = [];

  for (const element of document.querySelectorAll(selectors)) {
    addDarkModePatchCandidate(element, seen, candidates);
    if (candidates.length > 2600) {
      break;
    }
  }

  return candidates;
}

function addDarkModePatchCandidate(element, seen, candidates) {
  if (!(element instanceof HTMLElement) || seen.has(element) || shouldSkipDarkModeElement(element)) {
    return;
  }

  seen.add(element);
  candidates.push(element);

  const rect = element.getBoundingClientRect();
  const shouldInspectChildren = element === document.body
    || rect.width > 140
    || element.matches("[role='main'], main, nav, aside, [role='navigation'], [role='complementary'], [role='listbox'], [role='document'], [aria-label*='message body' i], [class*='reading' i], [class*='messageBody' i], [class*='message-body' i]");

  if (!shouldInspectChildren) {
    return;
  }

  for (const child of element.querySelectorAll(":scope > *")) {
    if (candidates.length > 2600) {
      return;
    }
    if (child instanceof HTMLElement && !seen.has(child)) {
      seen.add(child);
      candidates.push(child);
    }
  }
}

function normalizeOpenMessageBodySurfaces(pageRightEdge) {
  const bodyRoots = Array.from(document.querySelectorAll([
    "[aria-label*='message body' i]",
    "[aria-label*='Message body' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]",
    "[role='document']"
  ].join(", "))).filter((root, index, values) => root instanceof HTMLElement && values.indexOf(root) === index);

  for (const root of bodyRoots) {
    if (!(root instanceof HTMLElement) || shouldSkipDarkModeElement(root)) {
      continue;
    }

    const rootRect = root.getBoundingClientRect();
    if (rootRect.width <= 0 || rootRect.height <= 0 || rootRect.left < 560 || rootRect.left >= pageRightEdge) {
      continue;
    }

    rememberDarkModeOriginals(root);
    root.style.setProperty("background-color", "transparent", "important");
    root.style.setProperty("background-image", "none", "important");
    root.style.setProperty("box-shadow", "none", "important");
    root.style.setProperty("color", "#f7fafc", "important");
    root.setAttribute(DARK_MODE_PATCHED_ATTR, "1");

    for (const child of root.querySelectorAll("div, section, article, main, table, tbody, thead, tfoot, tr, td, th, p, ul, ol, li, blockquote, center, font")) {
      if (!(child instanceof HTMLElement) || shouldSkipDarkModeElement(child)) {
        continue;
      }

      const childRect = child.getBoundingClientRect();
      if (childRect.width <= 0 || childRect.height <= 0 || childRect.left < rootRect.left - 8 || childRect.right > pageRightEdge + 8) {
        continue;
      }

      rememberDarkModeOriginals(child);
      child.style.setProperty("background-color", "transparent", "important");
      child.style.setProperty("background-image", "none", "important");
      child.style.setProperty("box-shadow", "none", "important");
      child.style.setProperty("border-color", "transparent", "important");
      child.style.setProperty("filter", "none", "important");
      child.style.setProperty("mix-blend-mode", "normal", "important");
      if (isDarkRgb(window.getComputedStyle(child).color)) {
        child.style.setProperty("color", "#f7fafc", "important");
      } else {
        child.style.setProperty("color", "inherit", "important");
      }
      child.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }
  }
}

function normalizeMailListRowSurfaces(pageRightEdge) {
  const rows = Array.from(document.querySelectorAll(MAIL_LIST_ROW_SELECTOR))
    .filter((row, index, values) => row instanceof HTMLElement && values.indexOf(row) === index);

  for (const row of rows) {
    if (!(row instanceof HTMLElement) || shouldSkipDarkModeElement(row)) {
      continue;
    }

    const rowRect = row.getBoundingClientRect();
    if (!isMailListRowRect(rowRect, pageRightEdge)) {
      continue;
    }

    rememberDarkModeOriginals(row);
    row.style.setProperty("background-color", mailListBandSurfaceForElement(row), "important");
    row.style.setProperty("background-image", "none", "important");
    row.style.setProperty("box-shadow", "none", "important");
    row.style.setProperty("border-color", "#303741", "important");
    row.style.setProperty("color", row.matches("[aria-selected='true'], .lvHighlightAllClass, .selected") ? "#ffffff" : "#e7edf3", "important");
    row.setAttribute(DARK_MODE_PATCHED_ATTR, "1");

    for (const child of row.querySelectorAll("*")) {
      if (!(child instanceof HTMLElement) || shouldSkipDarkModeElement(child) || /^(SVG|PATH|USE|IMG)$/i.test(child.tagName)) {
        continue;
      }

      const childRect = child.getBoundingClientRect();
      if (!isMailListNestedSurfaceRect(childRect, rowRect)) {
        continue;
      }

      rememberDarkModeOriginals(child);
      child.style.setProperty("background-color", "transparent", "important");
      child.style.setProperty("background-image", "none", "important");
      child.style.setProperty("box-shadow", "none", "important");
      child.style.setProperty("border-color", "transparent", "important");
      child.style.setProperty("color", "inherit", "important");
      child.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }
  }
}

function normalizeSidebarNavigationRows(pageRightEdge) {
  const selectors = [
    "nav [role='treeitem']",
    "nav [role='option']",
    "nav [role='button']",
    "nav a",
    "aside [role='treeitem']",
    "aside [role='option']",
    "aside [role='button']",
    "aside a",
    "[role='navigation'] [role='treeitem']",
    "[role='navigation'] [role='option']",
    "[role='navigation'] [role='button']",
    "[role='navigation'] a",
    "[role='tree'] [role='treeitem']",
    "[role='tree'] [role='option']",
    "[role='tree'] [role='button']",
    "[role='complementary'] [role='treeitem']",
    "[role='complementary'] [role='option']",
    "[role='complementary'] [role='button']"
  ].join(", ");

  const rows = Array.from(document.querySelectorAll(selectors))
    .filter((row, index, values) => row instanceof HTMLElement && values.indexOf(row) === index);

  for (const row of rows) {
    if (!(row instanceof HTMLElement) || shouldSkipDarkModeElement(row)) {
      continue;
    }

    const rect = row.getBoundingClientRect();
    if (rect.right > Math.min(pageRightEdge, 280) || !isSidebarNavigationRow(row, rect)) {
      continue;
    }

    rememberDarkModeOriginals(row);
    row.style.setProperty("background-color", sidebarSurfaceForElement(row), "important");
    row.style.setProperty("background-image", "none", "important");
    row.style.setProperty("border-color", "transparent", "important");
    row.style.setProperty("border-radius", "6px", "important");
    row.style.setProperty("box-shadow", "none", "important");
    row.style.setProperty("color", sidebarTextForElement(row), "important");
    row.style.setProperty("outline", "none", "important");
    row.style.setProperty("overflow", "visible", "important");
    row.setAttribute(DARK_MODE_PATCHED_ATTR, "1");

    for (const child of row.querySelectorAll("*")) {
      if (!(child instanceof HTMLElement) || shouldSkipDarkModeElement(child) || /^(SVG|PATH|USE)$/i.test(child.tagName)) {
        continue;
      }

      const childRect = child.getBoundingClientRect();
      if (childRect.left < rect.left - 4 || childRect.right > rect.right + 4 || childRect.top < rect.top - 4 || childRect.bottom > rect.bottom + 4) {
        continue;
      }

      rememberDarkModeOriginals(child);
      child.style.setProperty("background-color", "transparent", "important");
      child.style.setProperty("background-image", "none", "important");
      child.style.setProperty("box-shadow", "none", "important");
      child.style.setProperty("color", "inherit", "important");
      child.style.setProperty("overflow", "visible", "important");
      child.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }
  }
}

function isMailListRowRect(rect, pageRightEdge) {
  return rect.width >= 160
    && rect.width <= 540
    && rect.height >= 22
    && rect.height <= 112
    && rect.left >= 220
    && rect.left < 700
    && rect.right <= Math.min(pageRightEdge + 4, 720)
    && rect.top >= 112;
}

function isMailListNestedSurfaceRect(rect, rowRect) {
  return rect.width > 0
    && rect.height > 0
    && rect.left >= rowRect.left - 2
    && rect.right <= rowRect.right + 2
    && rect.top >= rowRect.top - 2
    && rect.bottom <= rowRect.bottom + 2
    && rect.height <= Math.max(44, rowRect.height);
}

function clearDarkModeSurfaceFixes() {
  for (const element of document.querySelectorAll(`[${DARK_MODE_PATCHED_ATTR}]`)) {
    if (!(element instanceof HTMLElement)) {
      continue;
    }

    restoreStyleProperty(element, "background-color", DARK_MODE_ORIGINAL_BACKGROUND_ATTR);
    restoreStyleProperty(element, "background-image", DARK_MODE_ORIGINAL_IMAGE_ATTR);
    restoreStyleProperty(element, "color", DARK_MODE_ORIGINAL_COLOR_ATTR);
    restoreStyleProperty(element, "filter", DARK_MODE_ORIGINAL_FILTER_ATTR);
    restoreStyleProperty(element, "mix-blend-mode", DARK_MODE_ORIGINAL_BLEND_ATTR);
    restoreStyleProperty(element, "opacity", DARK_MODE_ORIGINAL_OPACITY_ATTR);
    restoreStyleProperty(element, "width", DARK_MODE_ORIGINAL_WIDTH_ATTR);
    restoreStyleProperty(element, "min-width", DARK_MODE_ORIGINAL_MIN_WIDTH_ATTR);
    restoreStyleProperty(element, "max-width", DARK_MODE_ORIGINAL_MAX_WIDTH_ATTR);
    restoreStyleProperty(element, "flex-basis", DARK_MODE_ORIGINAL_FLEX_BASIS_ATTR);
    restoreStyleProperty(element, "margin", DARK_MODE_ORIGINAL_MARGIN_ATTR);
    restoreStyleProperty(element, "padding", DARK_MODE_ORIGINAL_PADDING_ATTR);
    restoreStyleProperty(element, "border", DARK_MODE_ORIGINAL_BORDER_STYLE_ATTR);
    restoreStyleProperty(element, "border-color", DARK_MODE_ORIGINAL_BORDER_ATTR);
    restoreStyleProperty(element, "border-radius", DARK_MODE_ORIGINAL_BORDER_RADIUS_ATTR);
    restoreStyleProperty(element, "overflow", DARK_MODE_ORIGINAL_OVERFLOW_ATTR);
    restoreStyleProperty(element, "outline", DARK_MODE_ORIGINAL_OUTLINE_ATTR);
    element.removeAttribute(DARK_MODE_PATCHED_ATTR);
  }
}

function updateDarkModeHoverRow(event) {
  if (!document.documentElement.classList.contains(DARK_MODE_CLASS)) {
    setDarkModeHoverRow(null);
    setDarkModeSidebarHoverRow(null);
    return;
  }

  const target = event.target instanceof Element ? event.target : null;
  const hoverTarget = findDarkModeHoverRow(target);
  setDarkModeHoverRow(null);
  setDarkModeSidebarHoverRow(hoverTarget?.kind === "sidebar" ? hoverTarget.element : null);

  if (event.type === "focusin" && isInDarkModeSearchSurface(target)) {
    scheduleDarkModeSurfaceFixes({ immediate: true, delay: 40 });
  }
}

function clearDarkModeHoverRow(event) {
  if (!currentDarkModeHoverRow && !currentDarkModeSidebarHoverRow) {
    return;
  }

  const nextTarget = event.relatedTarget instanceof Element ? event.relatedTarget : null;
  if (nextTarget && currentDarkModeHoverRow?.contains(nextTarget)) {
    return;
  }
  if (nextTarget && currentDarkModeSidebarHoverRow?.contains(nextTarget)) {
    return;
  }

  setDarkModeHoverRow(null);
  setDarkModeSidebarHoverRow(null);
}

function setDarkModeHoverRow(row) {
  if (row === currentDarkModeHoverRow) {
    return;
  }

  if (currentDarkModeHoverRow) {
    currentDarkModeHoverRow.classList.remove(DARK_MODE_HOVER_ROW_CLASS);
  }

  currentDarkModeHoverRow = row;

  if (currentDarkModeHoverRow) {
    currentDarkModeHoverRow.classList.add(DARK_MODE_HOVER_ROW_CLASS);
  }
}

function setDarkModeSidebarHoverRow(row) {
  if (row === currentDarkModeSidebarHoverRow) {
    return;
  }

  if (currentDarkModeSidebarHoverRow) {
    currentDarkModeSidebarHoverRow.classList.remove(DARK_MODE_SIDEBAR_HOVER_CLASS);
  }

  currentDarkModeSidebarHoverRow = row;

  if (currentDarkModeSidebarHoverRow) {
    currentDarkModeSidebarHoverRow.classList.add(DARK_MODE_SIDEBAR_HOVER_CLASS);
  }
}

function findDarkModeHoverRow(target) {
  if (!(target instanceof Element) || shouldSkipDarkModeElement(target)) {
    return null;
  }

  let element = target instanceof HTMLElement ? target : target.parentElement;
  const selectors = "[role='option'], [role='treeitem'], [role='row'][aria-selected], [role='listitem'], .lvItem, .lvHighlightAllClass";
  let bestMatch = null;
  let bestScore = 0;

  for (let depth = 0; element && depth < 10; depth += 1, element = element.parentElement) {
    if (shouldSkipDarkModeElement(element)) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    const rowKind = element.matches(selectors) && isSingleHoverRow(rect, element) ? "mail" : isSidebarHoverRow(rect, element) ? "sidebar" : "";
    if (!rowKind) {
      continue;
    }

    const score = scoreHoverRow(rect, element, rowKind, depth);
    if (score > bestScore) {
      bestMatch = { element, kind: rowKind };
      bestScore = score;
    }
  }

  return bestMatch;
}

function isSingleHoverRow(rect, element) {
  if (rect.left < 220 || rect.width < 180 || rect.width > 520 || rect.height < 32 || rect.height > 96) {
    return false;
  }

  const text = normalizeText(element.textContent);
  if (!text || text.length > 1200) {
    return false;
  }

  const nestedRows = element.querySelectorAll("[role='option'], [role='treeitem'], [role='row'][aria-selected], [role='listitem'], .lvItem, .lvHighlightAllClass");
  return nestedRows.length <= 2;
}

function isSidebarHoverRow(rect, element) {
  if (rect.left > 245 || rect.width < 80 || rect.width > 245 || rect.height < 24 || rect.height > 42) {
    return false;
  }

  const text = normalizeText(element.textContent);
  if (!text || text.length > 90) {
    return false;
  }

  if (!/inbox|drafts|sent items|deleted items|junk e-mail|notes|favorites|^[\w\s.'-]+$|^\d+$/i.test(text)) {
    return false;
  }

  const nestedRows = Array.from(element.querySelectorAll("*")).filter((child) => {
    if (!(child instanceof HTMLElement)) {
      return false;
    }
    const childRect = child.getBoundingClientRect();
    return childRect.height >= 24 && childRect.height <= 42 && childRect.width >= 70;
  });

  return nestedRows.length <= 2;
}

function scoreHoverRow(rect, element, rowKind, depth) {
  const role = element.getAttribute("role") || "";
  const classText = String(element.className || "");
  let score = rect.width + rect.height * 2 - depth * 10;

  if (rowKind === "sidebar") {
    score += rect.left < 16 ? 120 : 60;
  }

  if (rowKind === "mail") {
    score += /option|row|listitem/i.test(role) ? 120 : 0;
    score += /lvItem|lvHighlight/i.test(classText) ? 80 : 0;
  }

  return score;
}

function rememberDarkModeOriginals(element) {
  if (element.hasAttribute(DARK_MODE_PATCHED_ATTR)) {
    return;
  }

  element.setAttribute(DARK_MODE_ORIGINAL_BACKGROUND_ATTR, element.style.getPropertyValue("background-color"));
  element.setAttribute(DARK_MODE_ORIGINAL_IMAGE_ATTR, element.style.getPropertyValue("background-image"));
  element.setAttribute(DARK_MODE_ORIGINAL_COLOR_ATTR, element.style.getPropertyValue("color"));
  element.setAttribute(DARK_MODE_ORIGINAL_BORDER_ATTR, element.style.getPropertyValue("border-color"));
  element.setAttribute(DARK_MODE_ORIGINAL_FILTER_ATTR, element.style.getPropertyValue("filter"));
  element.setAttribute(DARK_MODE_ORIGINAL_BLEND_ATTR, element.style.getPropertyValue("mix-blend-mode"));
  element.setAttribute(DARK_MODE_ORIGINAL_OPACITY_ATTR, element.style.getPropertyValue("opacity"));
  element.setAttribute(DARK_MODE_ORIGINAL_WIDTH_ATTR, element.style.getPropertyValue("width"));
  element.setAttribute(DARK_MODE_ORIGINAL_MIN_WIDTH_ATTR, element.style.getPropertyValue("min-width"));
  element.setAttribute(DARK_MODE_ORIGINAL_MAX_WIDTH_ATTR, element.style.getPropertyValue("max-width"));
  element.setAttribute(DARK_MODE_ORIGINAL_FLEX_BASIS_ATTR, element.style.getPropertyValue("flex-basis"));
  element.setAttribute(DARK_MODE_ORIGINAL_MARGIN_ATTR, element.style.getPropertyValue("margin"));
  element.setAttribute(DARK_MODE_ORIGINAL_PADDING_ATTR, element.style.getPropertyValue("padding"));
  element.setAttribute(DARK_MODE_ORIGINAL_BORDER_STYLE_ATTR, element.style.getPropertyValue("border"));
  element.setAttribute(DARK_MODE_ORIGINAL_BORDER_RADIUS_ATTR, element.style.getPropertyValue("border-radius"));
  element.setAttribute(DARK_MODE_ORIGINAL_OVERFLOW_ATTR, element.style.getPropertyValue("overflow"));
  element.setAttribute(DARK_MODE_ORIGINAL_OUTLINE_ATTR, element.style.getPropertyValue("outline"));
}

function restoreStyleProperty(element, property, attribute) {
  const original = element.getAttribute(attribute) || "";
  if (original) {
    element.style.setProperty(property, original);
  } else {
    element.style.removeProperty(property);
  }
  element.removeAttribute(attribute);
}

function shouldSkipDarkModeElement(element) {
  return element.id === SMARTMAIL_ROOT_ID
    || element.id === SMARTMAIL_BUTTON_ID
    || element.id === DARK_MODE_BUTTON_ID
    || Boolean(element.closest(`#${SMARTMAIL_ROOT_ID}, #${SMARTMAIL_BUTTON_ID}, #${DARK_MODE_BUTTON_ID}`));
}

function isInDarkModeSearchSurface(target) {
  if (!(target instanceof Element) || shouldSkipDarkModeElement(target)) {
    return false;
  }

  const searchElement = target.closest("[role='search'], [role='searchbox'], [aria-label*='Search Mail' i], input[type='search'], input[aria-label*='Search' i], input[placeholder*='Search' i], [role='textbox'][aria-label*='Search' i]");
  if (!(searchElement instanceof HTMLElement)) {
    return false;
  }

  const rect = searchElement.getBoundingClientRect();
  return isSearchSurfaceElement(searchElement, rect);
}

function darkSurfaceForRect(rect) {
  if (rect.top <= 58 || shouldFlattenTopStripSurface(rect)) {
    return "#101317";
  }
  if (rect.left >= 560) {
    return "#1e2329";
  }
  if (rect.left < 210) {
    return "#191d22";
  }
  if (rect.left < 560) {
    return MAIL_LIST_SURFACE;
  }
  return "#1e2329";
}

function isLightRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }
  return rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114 >= 176;
}

function isPaleRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }

  const brightness = rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114;
  const spread = Math.max(rgb.red, rgb.green, rgb.blue) - Math.min(rgb.red, rgb.green, rgb.blue);
  return brightness >= 132 && spread <= 92;
}

function isMailBlueRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }

  return rgb.blue > rgb.red + 18
    && rgb.green >= rgb.red + 8
    && rgb.blue >= 60
    && rgb.blue <= 120
    && rgb.red <= 70
    && rgb.green <= 95;
}

function shouldNeutralizeMailBlue(rect) {
  return rect.left >= 560 || rect.top <= 96 || rect.height <= 48;
}

function isRaisedDarkRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }

  const brightness = rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114;
  return brightness > 32 && brightness < 70;
}

function isBlackRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }

  const brightness = rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114;
  return brightness <= 28;
}

function isMismatchedMailListSurfaceRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }

  return Math.abs(rgb.red - 25) <= 2 && Math.abs(rgb.green - 29) <= 2 && Math.abs(rgb.blue - 34) <= 2;
}

function isInsideMailListRow(element) {
  return Boolean(element.closest(MAIL_LIST_ROW_SELECTOR));
}

function shouldFlattenReadingPaneSurface(rect) {
  return rect.left >= 560 && rect.width > 140;
}

function shouldFlattenTopStripSurface(rect) {
  return rect.top <= 108 && rect.height <= 64;
}

function shouldForceTopStripSurface(element, rect) {
  return isPatchableSurfaceElement(element)
    && !isCompactTextElement(element, rect)
    && rect.top <= 108
    && rect.left >= 190
    && rect.width >= 24
    && rect.height >= 6
    && rect.height <= 72;
}

function shouldForceReadingPaneSurface(element, rect) {
  return isPatchableSurfaceElement(element)
    && !isCompactTextElement(element, rect)
    && !isInsideOpenMessageBodySurface(element)
    && rect.left >= 560
    && rect.top >= 96
    && rect.width >= 80
    && rect.height >= 8;
}

function isPatchableSurfaceElement(element) {
  return !/^(A|B|BR|EM|I|IMG|PATH|SVG|SPAN|STRONG|USE)$/i.test(element.tagName);
}

function isSearchSurfaceElement(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|PATH|SVG|USE|IMG)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.top < 56 || rect.top > 126 || rect.left > 270 || rect.width < 18 || rect.width > 330 || rect.height < 18 || rect.height > 64) {
    return false;
  }

  const role = element.getAttribute("role") || "";
  const type = element.getAttribute("type") || "";
  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${element.getAttribute("placeholder") || ""} ${element.textContent || ""}`);
  const classText = String(element.className || "");
  const hasSearchSignal = /\bsearch\b/i.test(label)
    || /\bsearch\b/i.test(role)
    || /\bsearch\b/i.test(type)
    || /\bsearch\b/i.test(classText)
    || Boolean(element.querySelector("input[type='search'], input[aria-label*='Search' i], input[placeholder*='Search' i], [role='textbox'][aria-label*='Search' i]"));

  return hasSearchSignal && !element.closest(`#${SMARTMAIL_ROOT_ID}, #${SMARTMAIL_BUTTON_ID}, #${DARK_MODE_BUTTON_ID}`);
}

function parseCssPixels(value) {
  const match = String(value || "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function isOpenMessageAvatarElement(element, rect) {
  if (!(element instanceof HTMLElement) || rect.left < 520 || rect.top < 96 || rect.width < 16 || rect.width > 108 || rect.height < 16 || rect.height > 108) {
    return false;
  }

  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${element.getAttribute("alt") || ""} ${element.className || ""} ${element.dataset?.testid || ""}`);
  const hasAvatarSignal = /persona|avatar|profile|photo|picture|presence|contact|sender|from/i.test(label);
  const isImageLike = /^(IMG|PICTURE)$/i.test(element.tagName) || Boolean(element.querySelector("img, picture, [class*='image' i]"));
  const text = normalizeText(element.textContent);
  const style = window.getComputedStyle(element);
  const isRoundHeaderPlaceholder = rect.left < 660
    && rect.top < 260
    && Math.abs(rect.width - rect.height) <= 14
    && text.length <= 4
    && parseCssPixels(style.borderTopLeftRadius) >= Math.min(rect.width, rect.height) * 0.32;

  return (hasAvatarSignal || isRoundHeaderPlaceholder)
    && (isImageLike || isRoundHeaderPlaceholder)
    && Boolean(element.closest("[role='main'], [role='document'], [class*='reading' i], [class*='message' i]"));
}

function isOpenMessageSenderMetaElement(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|IMG|PATH|SVG|USE)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left < 540 || rect.top < 96 || rect.width < 40 || rect.width > 820 || rect.height < 12 || rect.height > 132) {
    return false;
  }

  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${element.textContent || ""} ${element.className || ""} ${element.dataset?.testid || ""}`);
  const hasHeaderSignal = /from|sender|sent|to:|cc:|bcc:|@|recipient|messageheader|message-header|timestamp|date/i.test(label);
  const hasReadingAncestor = Boolean(element.closest("[role='main'], [role='document'], [class*='reading' i], [class*='message' i]"));
  return hasHeaderSignal && hasReadingAncestor && !element.closest(MAIL_LIST_ROW_SELECTOR);
}

function isOpenMessageHeaderArtifactElement(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|IMG|PATH|SVG|USE)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left < 600 || rect.left > 1250 || rect.top < 128 || rect.top > 245 || rect.width < 18 || rect.width > 560 || rect.height < 10 || rect.height > 62) {
    return false;
  }

  if (element.closest(MAIL_LIST_ROW_SELECTOR)) {
    return false;
  }

  const text = normalizeText(element.textContent);
  const style = window.getComputedStyle(element);
  const background = style.backgroundColor;
  const hasBlackOrRaisedBackground = isBlackRgb(background) || isRaisedDarkRgb(background);
  const hasHeaderText = /@|from|sender|to:|cc:|bcc:|today|yesterday|\d{1,2}:\d{2}|am|pm/i.test(text);
  const hasReadingAncestor = Boolean(element.closest("[role='main'], [role='document'], [class*='reading' i], [class*='message' i]"));

  return hasReadingAncestor && hasBlackOrRaisedBackground && (hasHeaderText || text.length <= 180);
}

function isInsideOpenMessageBodySurface(element) {
  return Boolean(element.closest([
    "[aria-label*='message body' i]",
    "[aria-label*='Message body' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]",
    "[role='document']"
  ].join(", ")));
}

function isOpenMessageBodySurfaceElement(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|IMG|PICTURE|PATH|SVG|USE|BUTTON|INPUT|TEXTAREA|SELECT)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left < 650 || rect.top < 170 || rect.width < 18 || rect.height < 6 || rect.right > window.innerWidth + 8) {
    return false;
  }

  const bodyRoot = element.closest([
    "[aria-label*='message body' i]",
    "[aria-label*='Message body' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]",
    "[role='document']"
  ].join(", "));
  if (!bodyRoot || bodyRoot === element || element.closest(MAIL_LIST_ROW_SELECTOR)) {
    return false;
  }

  const style = window.getComputedStyle(element);
  const hasVisibleSurface = style.backgroundImage !== "none"
    || isLightRgb(style.backgroundColor)
    || isPaleRgb(style.backgroundColor)
    || isRaisedDarkRgb(style.backgroundColor)
    || isBlackRgb(style.backgroundColor)
    || isLightRgb(style.borderColor)
    || style.boxShadow !== "none";
  const text = normalizeText(element.textContent);
  const isBodyMarkup = /^(DIV|SECTION|ARTICLE|MAIN|TABLE|TBODY|THEAD|TFOOT|TR|TD|TH|P|UL|OL|LI|BLOCKQUOTE|CENTER|FONT)$/i.test(element.tagName);

  return isBodyMarkup && hasVisibleSurface && text.length < 5000;
}

function isReadingPaneScrollTarget(target) {
  if (!(target instanceof Element) || shouldSkipDarkModeElement(target)) {
    return false;
  }

  const element = target instanceof HTMLElement ? target : target.parentElement;
  if (!element) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  if (rect.left < 560 || rect.width < 180) {
    return false;
  }

  return Boolean(element.closest([
    "[role='main']",
    "[role='document']",
    "[aria-label*='message body' i]",
    "[aria-label*='reading pane' i]",
    "[class*='reading' i]",
    "[class*='messageBody' i]",
    "[class*='message-body' i]",
    "[data-testid*='message-body' i]",
    "[data-testid*='messageBody' i]"
  ].join(", ")));
}

function isMiddleColumnGutterElement(element, rect, pageRightEdge) {
  if (!(element instanceof HTMLElement) || shouldSkipDarkModeElement(element) || /^(HTML|BODY|SVG|PATH|USE|IMG|SPAN|STRONG|B)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left < 500 || rect.left > 720 || rect.right > pageRightEdge + 2 || rect.width <= 0 || rect.width > 76 || rect.height < 180 || rect.top < 88) {
    return false;
  }

  const role = element.getAttribute("role") || "";
  const classText = String(element.className || "");
  const styleText = element.getAttribute("style") || "";
  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""}`);
  const text = normalizeText(element.textContent);
  const hasDividerSignal = /separator|presentation/i.test(role)
    || /divider|splitter|gutter|resizer|separator|sizer|mailList|readingPane|readPane/i.test(classText)
    || /width\s*:\s*(?:0|1|2|4|8|12|16|24|32|40|44|48|56|64|72)px/i.test(styleText)
    || /divider|splitter|resize|separator/i.test(label);
  const hasDeadSpaceGeometry = text.length === 0
    && rect.left >= 520
    && rect.left <= 610
    && rect.top <= 112
    && rect.height >= window.innerHeight * 0.52
    && rect.width <= 76
    && element.children.length <= 2;

  return (hasDividerSignal || hasDeadSpaceGeometry) && text.length < 12 && !element.closest("[role='listbox'] [role='option'], [role='listbox'] [role='row'], [role='listitem']");
}

function isFilterControlElement(element, rect) {
  if (rect.top < 118 || rect.top > 190 || rect.left < 500 || rect.left > 680 || rect.width < 42 || rect.width > 170 || rect.height < 24 || rect.height > 54) {
    return false;
  }

  const tagName = element.tagName.toUpperCase();
  const role = element.getAttribute("role") || "";
  const text = normalizeText(element.textContent);
  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${text}`);
  return /^(BUTTON|A|DIV|SPAN)$/i.test(tagName) && /button|menuitem|option|^$/i.test(role) && /\bfilter\b/i.test(label);
}

function isInboxListHeaderSurface(element, rect) {
  if (!(element instanceof HTMLElement) || !isPatchableSurfaceElement(element)) {
    return false;
  }

  if (rect.top < 112 || rect.top > 186 || rect.left < 235 || rect.left > 690 || rect.width < 60 || rect.width > 460 || rect.height < 18 || rect.height > 78) {
    return false;
  }

  if (element.closest(MAIL_LIST_ROW_SELECTOR)) {
    return false;
  }

  const text = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${element.textContent || ""}`);
  const classText = String(element.className || "");
  const isFilterControl = /\bfilter\b/i.test(text) || /filter/i.test(classText);
  const isHeaderContainer = rect.width >= 140 && (element.children.length > 0 || /header|list|mail|inbox/i.test(classText) || /\binbox\b/i.test(text));

  return isFilterControl || isHeaderContainer;
}

function isMailListActionElement(element, rect) {
  if (rect.left < 235 || rect.left > 690 || rect.top < 170 || rect.width > 140 || rect.height > 42) {
    return false;
  }

  const role = element.getAttribute("role") || "";
  const label = normalizeText(`${element.getAttribute("aria-label") || ""} ${element.getAttribute("title") || ""} ${element.textContent || ""}`);
  const classText = String(element.className || "");
  const isKnownAction = /\b(delete|read|unread|flag|pin|archive|mark)\b/i.test(label)
    || /quick|hover|action|command|flag|pin|delete/i.test(classText)
    || /button|toolbar|menu|group|checkbox/i.test(role);

  if (!isKnownAction) {
    return false;
  }

  return Boolean(element.closest("[role='listbox'], [role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass"));
}

function isSidebarNavigationRow(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|SVG|PATH|USE|IMG|SPAN|STRONG|B)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left > 260 || rect.width < 70 || rect.width > 270 || rect.height < 22 || rect.height > 46) {
    return false;
  }

  const role = element.getAttribute("role") || "";
  const text = normalizeText(element.textContent);
  const classText = String(element.className || "");
  const isTreeRow = element.matches("[role='treeitem'], [role='option'], [role='button'], a")
    || /treeitem|option|button/i.test(role)
    || /folder|nav|favorite|inbox|selected/i.test(classText);
  const hasSidebarAncestor = Boolean(element.closest("nav, aside, [role='navigation'], [role='complementary'], [role='tree']"));

  if (!hasSidebarAncestor || !isTreeRow || !text || text.length > 120) {
    return false;
  }

  return /inbox|drafts|sent items|deleted items|junk e-mail|notes|favorites|archive|folders|^\d+$|^[\w\s.'-]+$/i.test(text);
}

function sidebarSurfaceForElement(element) {
  const state = normalizeText(`${element.getAttribute("aria-selected") || ""} ${element.getAttribute("aria-current") || ""} ${element.className || ""}`);
  return /\b(true|selected|current|active)\b/i.test(state) ? "#252c33" : "transparent";
}

function sidebarTextForElement(element) {
  const state = normalizeText(`${element.getAttribute("aria-selected") || ""} ${element.getAttribute("aria-current") || ""} ${element.className || ""}`);
  return /\b(true|selected|current|active)\b/i.test(state) ? "#ffffff" : "#d7dce2";
}

function isNestedMailRowSurface(element, rect) {
  if (!(element instanceof HTMLElement) || /^(SVG|PATH|USE|IMG)$/i.test(element.tagName)) {
    return false;
  }

  const row = element.closest("[role='option'], [role='row'][aria-selected], [role='listitem'], .lvItem, .lvHighlightAllClass");
  if (row && row !== element && rect.left >= 220 && rect.left <= 690 && rect.height <= 34) {
    return true;
  }

  const sidebarRow = element.closest("nav [role='treeitem'], aside [role='treeitem'], [role='navigation'] [role='treeitem'], [role='complementary'] [role='treeitem'], nav a, aside a");
  return Boolean(sidebarRow && sidebarRow !== element && rect.left <= 245 && rect.height <= 34);
}

function isMailListTextBandSurface(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|SVG|PATH|USE|IMG|BUTTON|SELECT|INPUT|TEXTAREA)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.top < 112 || rect.left < 245 || rect.left > 690 || rect.width < 18 || rect.width > 470 || rect.height < 6 || rect.height > 38) {
    return false;
  }

  if (element.matches("[role='listbox'], [role='tree'], [role='grid'], [role='table'], [role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass")) {
    return false;
  }

  const text = normalizeText(element.textContent);
  if (!text || text.length > 260) {
    return false;
  }

  const hasMailListAncestor = Boolean(element.closest("[role='listbox'], [role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass"));
  const looksLikeMessageBand = /@|external email|notification|announcement|program|deadline|course|student|dear|spring|summer|internship|career|guc|scad|\b(mon|tue|wed|thu|fri|sat|sun)\b|\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}/i.test(text);
  const isInMailColumn = rect.left >= 245 && rect.left <= 675 && rect.top >= 112;

  return isInMailColumn && (hasMailListAncestor || looksLikeMessageBand);
}

function isMailSubjectTextChip(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|SVG|PATH|USE|IMG|BUTTON|SELECT|INPUT|TEXTAREA)$/i.test(element.tagName)) {
    return false;
  }

  const row = element.closest("[role='listbox'] [role='option'], [role='option'], [role='row'][aria-selected], [role='listitem'], .lvItem, .lvHighlightAllClass");
  if (!row || row === element || rect.top < 112 || rect.left < 245 || rect.left > 690 || rect.height < 6 || rect.height > 30 || rect.width < 8 || rect.width > 470) {
    return false;
  }

  const text = normalizeText(element.textContent);
  if (!text || text.length > 220) {
    return false;
  }

  const classText = String(element.className || "");
  const role = element.getAttribute("role") || "";
  const style = window.getComputedStyle(element);
  const hasVisibleSurface = style.backgroundImage !== "none"
    || isLightRgb(style.backgroundColor)
    || isPaleRgb(style.backgroundColor)
    || isRaisedDarkRgb(style.backgroundColor)
    || isLightRgb(style.borderColor)
    || style.boxShadow !== "none";
  const looksLikeSubject = /subject|title|caption|preview|snippet|sender|from|email/i.test(classText)
    || /heading|link/i.test(role)
    || /^[^:]{3,160}$/.test(text);

  return hasVisibleSurface && looksLikeSubject;
}

function isOpenMessageHeaderTextChip(element, rect) {
  if (!(element instanceof HTMLElement) || /^(HTML|BODY|SVG|PATH|USE|IMG|BUTTON|SELECT|INPUT|TEXTAREA)$/i.test(element.tagName)) {
    return false;
  }

  if (rect.left < 600 || rect.top < 145 || rect.top > 310 || rect.width < 24 || rect.width > 760 || rect.height < 10 || rect.height > 56) {
    return false;
  }

  const text = normalizeText(element.textContent);
  if (!text || text.length > 240) {
    return false;
  }

  const style = window.getComputedStyle(element);
  const hasVisibleSurface = style.backgroundImage !== "none"
    || isLightRgb(style.backgroundColor)
    || isPaleRgb(style.backgroundColor)
    || isRaisedDarkRgb(style.backgroundColor)
    || isLightRgb(style.borderColor)
    || style.boxShadow !== "none";
  const hasReadingAncestor = Boolean(element.closest("[role='main'], [role='document'], [class*='reading' i], [class*='message' i]"));
  const looksLikeOpenHeader = /@|<[^>]+>|from|sender|reply all|^\w[\w\s.'-]{2,120}$/i.test(text);

  return hasReadingAncestor && hasVisibleSurface && looksLikeOpenHeader && !element.closest(MAIL_LIST_ROW_SELECTOR);
}

function normalizeMailListBandContainer(element) {
  const surface = mailListBandSurfaceForElement(element);
  const lineContainer = findMailListLineContainer(element);

  if (lineContainer) {
    rememberDarkModeOriginals(lineContainer);
    lineContainer.style.setProperty("background-color", surface, "important");
    lineContainer.style.setProperty("background-image", "none", "important");
    lineContainer.style.setProperty("box-shadow", "none", "important");
    lineContainer.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
  }
}

function findMailListLineContainer(element) {
  let current = element.parentElement;

  for (let depth = 0; current && depth < 7; depth += 1, current = current.parentElement) {
    if (shouldSkipDarkModeElement(current)) {
      return null;
    }

    const rect = current.getBoundingClientRect();
    if (current.matches("[role='listbox'], [role='tree'], [role='grid'], [role='table'], [role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass")) {
      continue;
    }

    const spansMailListWidth = rect.left <= 285 && rect.right >= 610 && rect.right <= 690;
    const isLineHeight = rect.height >= 10 && rect.height <= 30;
    if (!spansMailListWidth || !isLineHeight || rect.top < 150) {
      continue;
    }

    return current;
  }

  return null;
}

function mailListBandSurfaceForElement(element) {
  return MAIL_LIST_SURFACE;
}

function isTopCommandSpacerElement(element, rect) {
  if (rect.top > 125 || rect.left < 230 || rect.left > 390 || rect.width > 170 || rect.height < 30 || rect.height > 78) {
    return false;
  }

  const role = element.getAttribute("role") || "";
  const text = normalizeText(element.textContent);
  return (text.length <= 4 || /\bnew\b/i.test(text)) && /presentation|separator|button|none|^$/i.test(role);
}

function isCompactTextElement(element, rect) {
  const tagName = element.tagName.toUpperCase();
  const text = normalizeText(element.textContent);
  const classText = String(element.className || "");
  const role = element.getAttribute("role") || "";

  if (!text || text.length < 3 || text.length > 260 || rect.height > 76) {
    return false;
  }

  const isKnownTextRole = /^(H1|H2|H3|H4|H5|H6|LABEL|P)$/i.test(tagName)
    || /heading|link|button|menuitem/i.test(role)
    || element.hasAttribute("aria-level");
  const isMailHeaderText = /subject|title|caption|sender|from|recipient|email|address|inbox/i.test(classText)
    || /@/.test(text);
  const isMostlyText = element.children.length <= 3 && text.length / Math.max(rect.width, 1) > 0.01;

  return isKnownTextRole || isMailHeaderText || isMostlyText;
}

function isDarkRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }
  return rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114 <= 92;
}

function parseRgb(value) {
  const match = String(value || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([.\d]+))?\)/i);
  if (!match) {
    return null;
  }

  return {
    red: Number(match[1]),
    green: Number(match[2]),
    blue: Number(match[3]),
    alpha: match[4] === undefined ? 1 : Number(match[4])
  };
}

function readStoredDarkMode() {
  try {
    const stored = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
    return stored === null ? true : stored === "1";
  } catch {
    return true;
  }
}

function updateDarkModeToggle() {
  const button = document.getElementById(DARK_MODE_BUTTON_ID);
  const label = button?.querySelector("span:not([data-role])");
  const knob = button?.querySelector("[data-role='knob']");
  const enabled = document.documentElement.classList.contains(DARK_MODE_CLASS);
  if (!button || !(knob instanceof HTMLElement)) {
    return;
  }

  button.setAttribute("aria-pressed", String(enabled));
  button.style.background = enabled ? "#171a1f" : "#eef1f4";
  button.style.borderColor = enabled ? "#5f6670" : "rgba(95, 99, 104, 0.78)";
  if (label instanceof HTMLElement) {
    label.style.color = enabled ? "#e7edf3" : "#202124";
  }
  knob.style.transform = "translateX(0)";
  knob.style.background = enabled ? "#dce3eb" : "#202124";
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

  const controller = { cancelled: false };
  activeScanController = controller;
  try {
    postScanProgress("Scanning rendered mailbox...");
    const result = options.scanLoadedRows
      ? await scanLatestMail(limit, controller)
      : { messages: scrapeVisibleMail(limit), diagnostics: { scannedPages: 1, restoredScroll: true } };

    if (controller.cancelled) {
      frame.contentWindow.postMessage(
        {
          type: "GUC_SMARTMAIL_SCAN_STOPPED",
          message: "Analysis stopped"
        },
        "*"
      );
      return;
    }

    frame.contentWindow.postMessage(
      {
        type: "GUC_SMARTMAIL_VISIBLE_MAIL",
        messages: result.messages,
        diagnostics: result.diagnostics
      },
      "*"
    );
  } catch (error) {
    if (controller.cancelled) {
      frame.contentWindow.postMessage(
        {
          type: "GUC_SMARTMAIL_SCAN_STOPPED",
          message: "Analysis stopped"
        },
        "*"
      );
      return;
    }
    frame.contentWindow.postMessage(
      {
        type: "GUC_SMARTMAIL_SCAN_FAILED",
        message: error instanceof Error ? error.message : "Rendered mailbox scan failed"
      },
      "*"
    );
  } finally {
    if (activeScanController === controller) {
      activeScanController = null;
    }
  }
}

async function scanLatestMail(limit = 25, controller = null) {
  const deadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS;
  const scrollContainer = findMailScrollContainer();
  if (!scrollContainer) {
    const messages = await scrapeVisibleMailWithBodies(limit, 0, new Set(), deadline, controller);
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

  for (let page = 0; page < maxPages && messagesById.size < limit && Date.now() < deadline && !isScanCancelled(controller); page += 1) {
    scannedPages += 1;
    const countBeforePage = messagesById.size;
    const scanned = await scrapeVisibleMailWithBodies(limit - messagesById.size, messagesById.size, new Set(messagesById.keys()), deadline, controller);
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
    diagnostics: { scannedPages, openedRows, restoredScroll: true, strategy: "deep-rendered-scan", timedOut: Date.now() >= deadline, cancelled: isScanCancelled(controller) }
  };
}

function scrapeVisibleMail(limit = 25) {
  const candidates = findMailRows();
  const openMessage = findOpenMessageDetail();
  const messages = candidates.map((row, index) => rowToMessage(row, index, openMessage)).filter(Boolean);
  return dedupeMessages(messages).slice(0, limit);
}

async function scrapeVisibleMailWithBodies(limit = 25, offset = 0, seenIds = new Set(), deadline = Date.now() + FALLBACK_SCAN_TIMEOUT_MS, controller = null) {
  const rows = findMailRows();
  const messages = [];

  for (let index = 0; index < rows.length && messages.length < limit && Date.now() < deadline && !isScanCancelled(controller); index += 1) {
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
    if (isScanCancelled(controller)) {
      break;
    }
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

function isScanCancelled(controller) {
  return Boolean(controller?.cancelled);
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
    if (isApplyingDarkModeFixes) {
      return;
    }
    if (mutations.some((mutation) => mutation.target instanceof Element && mutation.target.closest(`#${SMARTMAIL_ROOT_ID}`))) {
      return;
    }
    const hasRelevantMailChange = mutations.some(isRelevantMailMutation);
    if (document.documentElement.classList.contains(DARK_MODE_CLASS) && hasRelevantMailChange) {
      const now = Date.now();
      const shouldRunFullPass = now - darkModeLastFullFixAt > DARK_MODE_FULL_FIX_INTERVAL_MS;
      scheduleDarkModeSurfaceFixes({ delay: shouldRunFullPass ? DARK_MODE_MUTATION_DELAY_MS : 650 });
    }
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => {
      if (shouldActivateSmartMail()) {
        ensureDarkModeToggle();
        if (document.documentElement.classList.contains(DARK_MODE_CLASS) && hasRelevantMailChange) {
          scheduleDarkModeSurfaceFixes({ delay: DARK_MODE_MUTATION_DELAY_MS });
        }
        return;
      }
      syncSmartMailRoute();
    }, 420);
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-selected", "class", "style", "hidden"]
  });
}

function isRelevantMailMutation(mutation) {
  if (mutation.target instanceof Element && mutation.target.closest(`#${SMARTMAIL_ROOT_ID}, #${SMARTMAIL_BUTTON_ID}, #${DARK_MODE_BUTTON_ID}`)) {
    return false;
  }

  if (mutation.type === "attributes") {
    const target = mutation.target;
    return target instanceof Element && Boolean(target.closest([
      "[role='main']",
      "[role='listbox']",
      "[role='option']",
      "[role='row']",
      "[role='listitem']",
      "[role='document']",
      "[aria-label*='message body' i]",
      "[aria-label*='reading pane' i]",
      "[class*='reading' i]",
      "[class*='message' i]",
      "nav",
      "aside",
      "[role='navigation']"
    ].join(", ")));
  }

  return Array.from(mutation.addedNodes).some((node) => {
    if (!(node instanceof Element) || node.closest(`#${SMARTMAIL_ROOT_ID}, #${SMARTMAIL_BUTTON_ID}, #${DARK_MODE_BUTTON_ID}`)) {
      return false;
    }
    const text = normalizeText(node.textContent);
    return text.length > 8 || node.matches("[role='option'], [role='row'], [role='listitem'], [role='document'], [aria-label*='message body' i], [class*='reading' i], [class*='message' i]");
  });
}

window.addEventListener("message", (event) => {
  if (event.data?.type === "GUC_SMARTMAIL_STOP_SCAN") {
    if (activeScanController) {
      activeScanController.cancelled = true;
    }
    postScanProgress("Stopping analysis...");
    return;
  }

  if (event.data?.type === "GUC_SMARTMAIL_REQUEST_SCAN") {
    const limit = Number.isFinite(event.data.limit) ? Number(event.data.limit) : 25;
    void postVisibleMail(limit, { scanLoadedRows: false });
  }
});

document.addEventListener("pointerover", updateDarkModeHoverRow, true);
document.addEventListener("pointerout", clearDarkModeHoverRow, true);
document.addEventListener("focusin", updateDarkModeHoverRow, true);
document.addEventListener("focusout", clearDarkModeHoverRow, true);
document.addEventListener("scroll", scheduleDarkModeScrollSurfaceFixes, true);
window.addEventListener("hashchange", syncSmartMailRoute);
window.addEventListener("popstate", syncSmartMailRoute);
window.addEventListener("resize", () => {
  setPanelWidth(currentPanelWidth, { persist: false });
  scheduleDarkModeSurfaceFixes({ delay: 140 });
});
window.setTimeout(syncSmartMailRoute, 300);
window.setTimeout(syncSmartMailRoute, 1200);
