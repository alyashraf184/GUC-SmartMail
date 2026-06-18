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
const DARK_MODE_ORIGINAL_SHADOW_ATTR = "data-guc-smartmail-original-shadow";
const DEFAULT_PANEL_WIDTH = 430;
const MIN_PANEL_WIDTH = 360;
const MAX_PANEL_WIDTH = 920;
const PANEL_WIDTH_VAR = "--guc-smartmail-panel-width";
const PANEL_WIDTH_STORAGE_KEY = "guc-smartmail-panel-width";
const TOP_BAR_CLEARANCE = 0;
const FALLBACK_SCAN_TIMEOUT_MS = 70000;
const ROW_BODY_WAIT_MS = 650;
const READING_PANE_MIN_WIDTH = 360;
let isPanelOpen = true;
let mutationObserver;
let currentPanelWidth = DEFAULT_PANEL_WIDTH;
let activeScanController = null;
let darkModeFixTimer = 0;

function createSmartMailPanel() {
  if (document.getElementById(SMARTMAIL_ROOT_ID)) {
    ensureLayoutStyle();
    ensureDarkModeStyle();
    ensureDarkModeToggle();
    applyStoredDarkMode();
    setPanelWidth(readStoredPanelWidth(), { persist: false });
    setSmartMailPanelOpen(true);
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
  frame.src = chrome.runtime.getURL(`panel.html?surface=extension&dark=${isDarkModeEnabled() ? "1" : "0"}`);
  frame.style.width = "100%";
  frame.style.height = "100%";
  frame.style.border = "0";
  frame.style.background = "#171a1f";
  frame.addEventListener("load", () => {
    postDarkModeToPanel(isDarkModeEnabled());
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
    setSmartMailPanelOpen(!isPanelOpen);
  });

  root.append(createResizeHandle(), frame);
  document.documentElement.append(root, toggle);
  updatePanelGeometry();
  ensureDarkModeToggle();
  if (isDarkModeEnabled()) {
    setSmartMailPanelOpen(true);
    scheduleDarkModeHostFixes({ immediate: true, followUps: true });
  }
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
  const reservedHostWidth = window.innerWidth < 980 ? 0 : READING_PANE_MIN_WIDTH;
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
  positionDarkModeToggle();
}

function setSmartMailPanelOpen(open) {
  const root = document.getElementById(SMARTMAIL_ROOT_ID);
  const toggle = document.getElementById(SMARTMAIL_BUTTON_ID);
  isPanelOpen = open;
  document.documentElement.classList.toggle(SMARTMAIL_OPEN_CLASS, isPanelOpen);
  if (root) {
    root.style.transform = isPanelOpen ? "translateX(0)" : `translateX(${currentPanelWidth}px)`;
  }
  if (toggle) {
    toggle.textContent = isPanelOpen ? "SmartMail" : "Open SmartMail";
    styleSmartMailToggle(toggle);
  }
  positionDarkModeToggle();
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
      background: #15191f !important;
      color: #e7edf3 !important;
      color-scheme: dark !important;
    }

    html.${DARK_MODE_CLASS} body,
    html.${DARK_MODE_CLASS} [role="main"],
    html.${DARK_MODE_CLASS} main,
    html.${DARK_MODE_CLASS} [role="region"] {
      scrollbar-color: #536170 #15191f !important;
    }

    html.${DARK_MODE_CLASS} body > *:not(#${SMARTMAIL_ROOT_ID}):not(#${SMARTMAIL_BUTTON_ID}):not(#${DARK_MODE_BUTTON_ID}):not(script):not(style):not(link):not(meta),
    html.${DARK_MODE_CLASS} [role="main"],
    html.${DARK_MODE_CLASS} main,
    html.${DARK_MODE_CLASS} [role="application"],
    html.${DARK_MODE_CLASS} #divMain,
    html.${DARK_MODE_CLASS} #divVLV,
    html.${DARK_MODE_CLASS} #divReadingPane {
      background-color: #15191f !important;
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} header,
    html.${DARK_MODE_CLASS} [role="banner"],
    html.${DARK_MODE_CLASS} [class*="top" i],
    html.${DARK_MODE_CLASS} [class*="command" i],
    html.${DARK_MODE_CLASS} [class*="toolbar" i],
    html.${DARK_MODE_CLASS} [class*="ribbon" i],
    html.${DARK_MODE_CLASS} [class*="commandBar" i],
    html.${DARK_MODE_CLASS} [class*="CommandBar" i],
    html.${DARK_MODE_CLASS} [class*="suiteBar" i],
    html.${DARK_MODE_CLASS} [class*="SuiteBar" i],
    html.${DARK_MODE_CLASS} [class*="owaTop" i],
    html.${DARK_MODE_CLASS} [class*="OwaTop" i],
    html.${DARK_MODE_CLASS} #divToolbar,
    html.${DARK_MODE_CLASS} #divTopBar,
    html.${DARK_MODE_CLASS} #divAppHeader,
    html.${DARK_MODE_CLASS} #divRibbon,
    html.${DARK_MODE_CLASS} #divCommandBar {
      background-color: #171c22 !important;
      background-image: none !important;
      border-color: #303945 !important;
      color: #edf2f7 !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} nav,
    html.${DARK_MODE_CLASS} aside:not(#${SMARTMAIL_ROOT_ID}),
    html.${DARK_MODE_CLASS} [role="navigation"],
    html.${DARK_MODE_CLASS} [role="complementary"],
    html.${DARK_MODE_CLASS} [class*="folder" i],
    html.${DARK_MODE_CLASS} [class*="navPane" i],
    html.${DARK_MODE_CLASS} [class*="leftPane" i],
    html.${DARK_MODE_CLASS} #divFolderPane,
    html.${DARK_MODE_CLASS} #divFolders,
    html.${DARK_MODE_CLASS} #divMailTree,
    html.${DARK_MODE_CLASS} #divNavigationPane,
    html.${DARK_MODE_CLASS} #divSearch,
    html.${DARK_MODE_CLASS} #divSearchBox,
    html.${DARK_MODE_CLASS} .owaFolderPane,
    html.${DARK_MODE_CLASS} .owaNavigationPane,
    html.${DARK_MODE_CLASS} .treeNode {
      background-color: #181d23 !important;
      background-image: none !important;
      border-color: #303945 !important;
      color: #d7dfe8 !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane *,
    html.${DARK_MODE_CLASS} #divFolders *,
    html.${DARK_MODE_CLASS} #divMailTree *,
    html.${DARK_MODE_CLASS} #divNavigationPane *,
    html.${DARK_MODE_CLASS} .owaFolderPane *,
    html.${DARK_MODE_CLASS} .owaNavigationPane * {
      border-color: #303945 !important;
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane [aria-selected="true"],
    html.${DARK_MODE_CLASS} #divFolders [aria-selected="true"],
    html.${DARK_MODE_CLASS} #divMailTree [aria-selected="true"],
    html.${DARK_MODE_CLASS} #divNavigationPane [aria-selected="true"],
    html.${DARK_MODE_CLASS} #divFolderPane .selected,
    html.${DARK_MODE_CLASS} #divFolders .selected,
    html.${DARK_MODE_CLASS} #divMailTree .selected,
    html.${DARK_MODE_CLASS} #divNavigationPane .selected,
    html.${DARK_MODE_CLASS} #divFolderPane .is-selected,
    html.${DARK_MODE_CLASS} #divFolders .is-selected,
    html.${DARK_MODE_CLASS} #divMailTree .is-selected,
    html.${DARK_MODE_CLASS} #divNavigationPane .is-selected,
    html.${DARK_MODE_CLASS} .treeNode:hover {
      background-color: #263b45 !important;
      background-image: none !important;
      color: #ffffff !important;
      box-shadow: inset 3px 0 0 #66c6d4 !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} #divFolders [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} #divMailTree [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} #divNavigationPane [aria-selected="true"] *,
    html.${DARK_MODE_CLASS} #divFolderPane .selected *,
    html.${DARK_MODE_CLASS} #divFolders .selected *,
    html.${DARK_MODE_CLASS} #divMailTree .selected *,
    html.${DARK_MODE_CLASS} #divNavigationPane .selected *,
    html.${DARK_MODE_CLASS} #divFolderPane .is-selected *,
    html.${DARK_MODE_CLASS} #divFolders .is-selected *,
    html.${DARK_MODE_CLASS} #divMailTree .is-selected *,
    html.${DARK_MODE_CLASS} #divNavigationPane .is-selected * {
      background-color: transparent !important;
      background-image: none !important;
      color: inherit !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divFolders [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divMailTree [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divNavigationPane [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divFolderPane [style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divFolders [style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divMailTree [style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} #divNavigationPane [style*="background: rgb(255, 255, 255)" i] {
      background-color: #263b45 !important;
      background-image: none !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane [style*="background" i]:not([aria-selected="true"]):not(.selected):not(.is-selected),
    html.${DARK_MODE_CLASS} #divFolders [style*="background" i]:not([aria-selected="true"]):not(.selected):not(.is-selected),
    html.${DARK_MODE_CLASS} #divMailTree [style*="background" i]:not([aria-selected="true"]):not(.selected):not(.is-selected),
    html.${DARK_MODE_CLASS} #divNavigationPane [style*="background" i]:not([aria-selected="true"]):not(.selected):not(.is-selected) {
      background-color: transparent !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} #divFolderPane a:hover,
    html.${DARK_MODE_CLASS} #divFolders a:hover,
    html.${DARK_MODE_CLASS} #divMailTree a:hover,
    html.${DARK_MODE_CLASS} #divNavigationPane a:hover,
    html.${DARK_MODE_CLASS} #divFolderPane [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} #divFolders [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} #divMailTree [role="treeitem"]:hover,
    html.${DARK_MODE_CLASS} #divNavigationPane [role="treeitem"]:hover {
      background-color: #222b35 !important;
      background-image: none !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} [role="listbox"],
    html.${DARK_MODE_CLASS} [role="grid"],
    html.${DARK_MODE_CLASS} [role="table"],
    html.${DARK_MODE_CLASS} [class*="messageList" i],
    html.${DARK_MODE_CLASS} [class*="mailList" i],
    html.${DARK_MODE_CLASS} #divListView,
    html.${DARK_MODE_CLASS} #divLV,
    html.${DARK_MODE_CLASS} .lvView,
    html.${DARK_MODE_CLASS} .lvContainer {
      background-color: #1d232a !important;
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} #divVLV,
    html.${DARK_MODE_CLASS} #divReadingPane,
    html.${DARK_MODE_CLASS} [class*="reading" i],
    html.${DARK_MODE_CLASS} [class*="readPane" i] {
      background-color: #15191f !important;
      border-color: #3a4654 !important;
      color: #e7edf3 !important;
    }

    html.${DARK_MODE_CLASS} [role="separator"],
    html.${DARK_MODE_CLASS} [aria-orientation="vertical"],
    html.${DARK_MODE_CLASS} [class*="splitter" i],
    html.${DARK_MODE_CLASS} [class*="divider" i] {
      background-color: #3a4654 !important;
      background-image: none !important;
      border-color: #3a4654 !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [class*="date" i],
    html.${DARK_MODE_CLASS} [class*="group" i],
    html.${DARK_MODE_CLASS} [class*="header" i],
    html.${DARK_MODE_CLASS} .lvHeader,
    html.${DARK_MODE_CLASS} .lvDate,
    html.${DARK_MODE_CLASS} .lvGroupHeader {
      background-color: #171c22 !important;
      background-image: none !important;
      border-color: #303945 !important;
      color: #d7dfe8 !important;
      box-shadow: none !important;
    }

    html.${DARK_MODE_CLASS} [role="option"],
    html.${DARK_MODE_CLASS} [role="row"],
    html.${DARK_MODE_CLASS} [role="listitem"],
    html.${DARK_MODE_CLASS} .lvItem,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass {
      background-color: #1d232a !important;
      background-image: none !important;
      border-color: #303945 !important;
      color: #e7edf3 !important;
      box-shadow: none !important;
      transition: background-color 110ms ease, color 110ms ease, border-color 110ms ease !important;
    }

    html.${DARK_MODE_CLASS} [role="option"] *,
    html.${DARK_MODE_CLASS} [role="row"] *,
    html.${DARK_MODE_CLASS} [role="listitem"] *,
    html.${DARK_MODE_CLASS} .lvItem *,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass * {
      background-color: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} [role="option"]:hover,
    html.${DARK_MODE_CLASS} [role="row"]:hover,
    html.${DARK_MODE_CLASS} [role="listitem"]:hover,
    html.${DARK_MODE_CLASS} .lvItem:hover,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass:hover {
      background-color: #252d36 !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} [role="option"][aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="row"][aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="listitem"][aria-selected="true"],
    html.${DARK_MODE_CLASS} [role="treeitem"][aria-selected="true"],
    html.${DARK_MODE_CLASS} .lvItem.selected,
    html.${DARK_MODE_CLASS} .lvHighlightAllClass {
      background-color: #263b45 !important;
      border-color: #4b7481 !important;
      color: #ffffff !important;
    }

    html.${DARK_MODE_CLASS} a,
    html.${DARK_MODE_CLASS} button,
    html.${DARK_MODE_CLASS} [role="button"] {
      color: inherit !important;
    }

    html.${DARK_MODE_CLASS} input,
    html.${DARK_MODE_CLASS} textarea,
    html.${DARK_MODE_CLASS} select {
      background-color: #222932 !important;
      border-color: #3a4654 !important;
      color: #edf2f7 !important;
      color-scheme: dark !important;
    }

    html.${DARK_MODE_CLASS} input::placeholder,
    html.${DARK_MODE_CLASS} textarea::placeholder {
      color: #9aa8b6 !important;
    }

    html.${DARK_MODE_CLASS} [style*="background-color: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} [style*="background: rgb(255, 255, 255)" i],
    html.${DARK_MODE_CLASS} [style*="background-color:#fff" i],
    html.${DARK_MODE_CLASS} [style*="background:#fff" i],
    html.${DARK_MODE_CLASS} [style*="background-color: white" i],
    html.${DARK_MODE_CLASS} [style*="background: white" i] {
      background-color: #20262e !important;
      background-image: none !important;
    }

    html.${DARK_MODE_CLASS} [style*="color: rgb(0, 0, 0)" i],
    html.${DARK_MODE_CLASS} [style*="color:#000" i],
    html.${DARK_MODE_CLASS} [style*="color: black" i] {
      color: #edf2f7 !important;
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
    positionDarkModeToggle();
    updateDarkModeToggle();
    return;
  }

  const button = document.createElement("button");
  button.id = DARK_MODE_BUTTON_ID;
  button.type = "button";
  button.title = "Toggle dark mode";
  button.setAttribute("aria-label", "Toggle dark mode");
  button.style.position = "fixed";
  button.style.top = "7px";
  button.style.display = "inline-flex";
  button.style.alignItems = "center";
  button.style.justifyContent = "space-between";
  button.style.gap = "5px";
  button.style.width = "68px";
  button.style.height = "24px";
  button.style.padding = "2px 3px 2px 8px";
  button.style.border = "1px solid rgba(95, 99, 104, 0.55)";
  button.style.borderRadius = "999px";
  button.style.background = "#f6f8fa";
  button.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.16)";
  button.style.boxSizing = "border-box";
  button.style.appearance = "none";
  button.style.webkitAppearance = "none";
  button.style.margin = "0";
  button.style.overflow = "hidden";
  button.style.lineHeight = "1";
  button.style.cursor = "pointer";
  button.style.zIndex = "2147483645";
  button.style.transition = "background 140ms ease, border-color 140ms ease, box-shadow 140ms ease";

  const label = document.createElement("span");
  label.dataset.role = "label";
  label.textContent = "Dark";
  label.style.font = "700 10px Inter, Segoe UI, sans-serif";
  label.style.lineHeight = "1";
  label.style.pointerEvents = "none";
  label.style.userSelect = "none";

  const knob = document.createElement("span");
  knob.dataset.role = "knob";
  knob.setAttribute("aria-hidden", "true");
  knob.style.display = "grid";
  knob.style.placeItems = "center";
  knob.style.width = "18px";
  knob.style.height = "18px";
  knob.style.flex = "0 0 18px";
  knob.style.borderRadius = "50%";
  knob.style.font = "700 12px/1 Inter, Segoe UI, sans-serif";
  knob.style.boxShadow = "none";
  knob.style.transition = "background 140ms ease, color 140ms ease";

  button.append(label, knob);
  button.addEventListener("click", () => setDarkMode(!isDarkModeEnabled()));
  button.addEventListener("focus", () => {
    button.style.outline = "2px solid rgba(102, 198, 212, 0.58)";
    button.style.outlineOffset = "2px";
  });
  button.addEventListener("blur", () => {
    button.style.outline = "none";
    button.style.outlineOffset = "0";
  });
  document.documentElement.append(button);
  positionDarkModeToggle();
  updateDarkModeToggle();
}

function positionDarkModeToggle() {
  const button = document.getElementById(DARK_MODE_BUTTON_ID);
  if (!button) {
    return;
  }

  const pageRightEdge = isPanelOpen ? window.innerWidth - currentPanelWidth : window.innerWidth;
  const buttonWidth = 68;
  const reservedTopIcons = 142;
  const left = Math.max(8, pageRightEdge - reservedTopIcons - buttonWidth);
  button.style.left = `${left}px`;
  button.style.right = "auto";
  if (pageRightEdge < buttonWidth + 24) {
    button.style.left = "8px";
  }
}

function readStoredDarkMode() {
  try {
    const stored = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
    return stored === null ? false : stored === "1";
  } catch {
    return false;
  }
}

function applyStoredDarkMode() {
  setDarkMode(readStoredDarkMode(), { persist: false });
}

function isDarkModeEnabled() {
  return document.documentElement.classList.contains(DARK_MODE_CLASS);
}

function setDarkMode(enabled, options = {}) {
  document.documentElement.classList.toggle(DARK_MODE_CLASS, enabled);
  if (enabled) {
    if (document.getElementById(SMARTMAIL_ROOT_ID) && !isPanelOpen) {
      setSmartMailPanelOpen(true);
    }
    scheduleDarkModeHostFixes({ immediate: true, followUps: true });
  } else {
    window.clearTimeout(darkModeFixTimer);
    clearDarkModeHostFixes();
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

function scheduleDarkModeHostFixes(options = {}) {
  if (!isDarkModeEnabled()) {
    return;
  }

  window.clearTimeout(darkModeFixTimer);
  if (options.immediate === true) {
    applyDarkModeHostFixes();
    window.requestAnimationFrame(() => {
      if (isDarkModeEnabled()) {
        applyDarkModeHostFixes();
      }
    });
  }
  darkModeFixTimer = window.setTimeout(() => {
    if (isDarkModeEnabled()) {
      applyDarkModeHostFixes();
    }
  }, Number.isFinite(options.delay) ? options.delay : 120);

  if (options.followUps === true) {
    for (const delay of [250, 600, 1200, 2400]) {
      window.setTimeout(() => {
        if (isDarkModeEnabled()) {
          applyDarkModeHostFixes();
        }
      }, delay);
    }
  }
}

function applyDarkModeHostFixes() {
  const pageRightEdge = isPanelOpen ? window.innerWidth - currentPanelWidth : window.innerWidth;
  const elements = Array.from(document.body.querySelectorAll("*"));

  for (const element of elements) {
    if (!(element instanceof HTMLElement) || shouldSkipDarkModeHostFix(element)) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.left >= pageRightEdge || rect.top > window.innerHeight + 80) {
      continue;
    }

    const style = window.getComputedStyle(element);
    const lightBackground = isLightRgb(style.backgroundColor);
    const darkText = isDarkRgb(style.color);
    const inTopBar = rect.top < 122 && rect.height <= 64 && rect.right <= pageRightEdge + 4;
    const inLeftPane = rect.left < 230 && rect.right <= 245;
    const inMailList = rect.left >= 195 && rect.left <= 610 && rect.top >= 80 && rect.width <= 430;
    const inReadingSeparator = rect.left >= 620 && rect.left <= 700 && rect.width <= 4 && rect.height > 160;
    const inMailListDivider = inMailList && rect.width >= 300 && rect.height <= 3;
    const isRowChild = Boolean(element.closest("[role='option'], [role='row'], [role='listitem'], .lvItem, .lvHighlightAllClass"));
    const looksLikeFolderRow = inLeftPane && rect.height >= 18 && rect.height <= 42 && rect.width >= 24;
    const selectedFolderRow = looksLikeFolderRow && (lightBackground || /selected|highlight|active/i.test(String(element.className || "")) || element.getAttribute("aria-selected") === "true");
    const looksLikeDateDivider = inMailList && rect.height >= 18 && rect.height <= 34 && rect.width >= 300 && /^(today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\w+day)$/i.test(normalizeText(element.textContent));

    if (!inTopBar && !inLeftPane && !inMailList && !inReadingSeparator && !inMailListDivider && !element.hasAttribute(DARK_MODE_PATCHED_ATTR)) {
      continue;
    }

    if (lightBackground || selectedFolderRow || looksLikeDateDivider || inReadingSeparator || inMailListDivider || element.hasAttribute(DARK_MODE_PATCHED_ATTR)) {
      rememberDarkModeHostOriginals(element);
      const surface = isRowChild
        ? "transparent"
        : selectedFolderRow
          ? "#263b45"
          : inMailListDivider
            ? "#303945"
            : looksLikeDateDivider || inTopBar
            ? "#171c22"
            : inReadingSeparator
              ? "#3a4654"
              : inMailList
                ? "#1d232a"
                : "#181d23";
      element.style.setProperty("background-color", surface, "important");
      element.style.setProperty("background-image", "none", "important");
      if (selectedFolderRow) {
        element.style.setProperty("box-shadow", "inset 3px 0 0 #66c6d4", "important");
      } else {
        element.style.setProperty("box-shadow", "none", "important");
      }
      element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }

    if (darkText && (inTopBar || inLeftPane || inMailList)) {
      rememberDarkModeHostOriginals(element);
      element.style.setProperty("color", inLeftPane ? "#d7dfe8" : "#e7edf3", "important");
      element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
    }
  }

  applyDarkModeGeometryFallbacks(pageRightEdge);
}

function applyDarkModeGeometryFallbacks(pageRightEdge) {
  const regions = [
    { left: 0, right: 246, top: 52, bottom: window.innerHeight, surface: "#181d23", text: "#d7dfe8" },
    { left: 246, right: 680, top: 112, bottom: window.innerHeight, surface: "#1d232a", text: "#e7edf3" },
    { left: 246, right: pageRightEdge, top: 60, bottom: 112, surface: "#171c22", text: "#edf2f7" }
  ];

  for (const element of document.body.querySelectorAll("*")) {
    if (!(element instanceof HTMLElement) || shouldSkipDarkModeHostFix(element)) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.left >= pageRightEdge || rect.top > window.innerHeight + 80) {
      continue;
    }

    const region = regions.find((candidate) =>
      rect.left >= candidate.left - 2
      && rect.right <= candidate.right + 2
      && rect.top >= candidate.top - 2
      && rect.bottom <= candidate.bottom + 2
    );
    if (!region) {
      continue;
    }

    const style = window.getComputedStyle(element);
    const text = normalizeText(element.textContent);
    const isFolderSelectionBand = region.left === 0
      && rect.height >= 20
      && rect.height <= 42
      && rect.width >= 22
      && (isLightRgb(style.backgroundColor) || /inbox|drafts|sent items|deleted items|junk e-mail|notes|^\d+$/i.test(text));
    const isDateBand = region.left === 246
      && rect.height >= 16
      && rect.height <= 36
      && rect.width >= 260
      && /^(today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\w+day)$/i.test(text);
    const isLightSurface = isLightRgb(style.backgroundColor) || style.backgroundImage !== "none";
    const isSeparator = rect.width <= 5 || rect.height <= 3;

    if (!isFolderSelectionBand && !isDateBand && !isLightSurface && !isSeparator && !element.hasAttribute(DARK_MODE_PATCHED_ATTR)) {
      continue;
    }

    rememberDarkModeHostOriginals(element);
    const surface = isFolderSelectionBand ? "#263b45" : isDateBand ? "#171c22" : isSeparator ? "#303945" : region.surface;
    element.style.setProperty("background-color", surface, "important");
    element.style.setProperty("background-image", "none", "important");
    element.style.setProperty("color", isFolderSelectionBand ? "#ffffff" : region.text, "important");
    element.style.setProperty("box-shadow", isFolderSelectionBand ? "inset 3px 0 0 #66c6d4" : "none", "important");
    element.setAttribute(DARK_MODE_PATCHED_ATTR, "1");
  }
}

function clearDarkModeHostFixes() {
  for (const element of document.querySelectorAll(`[${DARK_MODE_PATCHED_ATTR}]`)) {
    if (!(element instanceof HTMLElement)) {
      continue;
    }
    restoreStyleProperty(element, "background-color", DARK_MODE_ORIGINAL_BACKGROUND_ATTR);
    restoreStyleProperty(element, "color", DARK_MODE_ORIGINAL_COLOR_ATTR);
    restoreStyleProperty(element, "box-shadow", DARK_MODE_ORIGINAL_SHADOW_ATTR);
    element.style.removeProperty("background-image");
    element.removeAttribute(DARK_MODE_PATCHED_ATTR);
  }
}

function rememberDarkModeHostOriginals(element) {
  if (!element.hasAttribute(DARK_MODE_ORIGINAL_BACKGROUND_ATTR)) {
    element.setAttribute(DARK_MODE_ORIGINAL_BACKGROUND_ATTR, element.style.getPropertyValue("background-color"));
  }
  if (!element.hasAttribute(DARK_MODE_ORIGINAL_COLOR_ATTR)) {
    element.setAttribute(DARK_MODE_ORIGINAL_COLOR_ATTR, element.style.getPropertyValue("color"));
  }
  if (!element.hasAttribute(DARK_MODE_ORIGINAL_SHADOW_ATTR)) {
    element.setAttribute(DARK_MODE_ORIGINAL_SHADOW_ATTR, element.style.getPropertyValue("box-shadow"));
  }
}

function restoreStyleProperty(element, property, attribute) {
  const value = element.getAttribute(attribute);
  if (value) {
    element.style.setProperty(property, value);
  } else {
    element.style.removeProperty(property);
  }
  element.removeAttribute(attribute);
}

function shouldSkipDarkModeHostFix(element) {
  return Boolean(
    element.closest(`#${SMARTMAIL_ROOT_ID}, #${SMARTMAIL_BUTTON_ID}, #${DARK_MODE_BUTTON_ID}`)
      || /^(HTML|HEAD|BODY|SCRIPT|STYLE|LINK|META|SVG|PATH|USE|IMG|IFRAME)$/i.test(element.tagName)
  );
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

function isLightRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }
  return rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114 >= 170;
}

function isDarkRgb(value) {
  const rgb = parseRgb(value);
  if (!rgb || rgb.alpha === 0) {
    return false;
  }
  return rgb.red * 0.299 + rgb.green * 0.587 + rgb.blue * 0.114 <= 95;
}

function updateDarkModeToggle() {
  const button = document.getElementById(DARK_MODE_BUTTON_ID);
  if (!(button instanceof HTMLElement)) {
    return;
  }

  const label = button.querySelector("[data-role='label']");
  const knob = button.querySelector("[data-role='knob']");
  const enabled = isDarkModeEnabled();
  button.setAttribute("aria-pressed", String(enabled));
  button.style.background = enabled ? "#171c22" : "#f6f8fa";
  button.style.borderColor = enabled ? "#536170" : "rgba(95, 99, 104, 0.55)";
  button.style.boxShadow = enabled ? "0 6px 16px rgba(0, 0, 0, 0.28)" : "0 4px 12px rgba(0, 0, 0, 0.16)";
  button.style.outline = "none";
  if (label instanceof HTMLElement) {
    label.style.color = enabled ? "#edf2f7" : "#202733";
  }
  if (knob instanceof HTMLElement) {
    knob.textContent = "";
    knob.style.background = enabled ? "#66c6d4" : "#202733";
    knob.style.color = enabled ? "#102027" : "#ffffff";
  }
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
    if (mutations.some((mutation) => mutation.target instanceof Element && mutation.target.closest(`#${SMARTMAIL_ROOT_ID}`))) {
      return;
    }
    if (isDarkModeEnabled()) {
      scheduleDarkModeHostFixes({ delay: 160 });
    }
    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => {
      if (shouldActivateSmartMail()) {
        return;
      }
      syncSmartMailRoute();
    }, 300);
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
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
    void postVisibleMail(limit, { scanLoadedRows: true });
  }
});

window.addEventListener("hashchange", syncSmartMailRoute);
window.addEventListener("popstate", syncSmartMailRoute);
window.addEventListener("resize", () => {
  setPanelWidth(currentPanelWidth, { persist: false });
  scheduleDarkModeHostFixes({ delay: 120 });
});
document.addEventListener("scroll", () => scheduleDarkModeHostFixes({ delay: 120 }), true);
window.setTimeout(syncSmartMailRoute, 300);
window.setTimeout(syncSmartMailRoute, 1200);
