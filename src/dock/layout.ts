/**
 * The page rules that make room for the dock: GUC mail (OWA) is squeezed to the left instead of
 * being covered. Ported from the first SmartMail extension, which was checked on GUC's OWA.
 */
export const DOCK_ROOT_ID = "guc-smartmail-dock";
export const DOCK_TAB_ID = "guc-smartmail-tab";
export const OPEN_CLASS = "guc-smartmail-open";
export const WIDTH_VAR = "--guc-smartmail-width";

const ours = `:not(#${DOCK_ROOT_ID}):not(#${DOCK_TAB_ID})`;
const open = `html.${OPEN_CLASS}`;

export const layoutCss = `
${open} body {
  box-sizing: border-box !important;
  padding-right: var(${WIDTH_VAR}) !important;
  overflow-x: hidden !important;
}

${open}, ${open} body {
  max-width: 100vw !important;
}

${open} body > *${ours}:not(script):not(style):not(link):not(meta) {
  box-sizing: border-box !important;
  max-width: calc(100vw - var(${WIDTH_VAR})) !important;
}

${open} [role="main"], ${open} main,
${open} [class*="app" i], ${open} [class*="layout" i], ${open} [class*="shell" i],
${open} [class*="split" i], ${open} [class*="reading" i], ${open} [class*="readPane" i] {
  box-sizing: border-box !important;
  min-width: 0 !important;
}

${open} [role="main"], ${open} main {
  max-width: calc(100vw - var(${WIDTH_VAR})) !important;
  margin-right: 0 !important;
  padding-right: 0 !important;
  overflow-x: hidden !important;
}

${open} [role="main"] > *, ${open} main > *,
${open} [class*="split" i] > *, ${open} [class*="layout" i] > * {
  min-width: 0 !important;
  flex-shrink: 1 !important;
}

/* OWA pins pop-ups and flyouts to the right edge; keep them beside the dock. */
${open} [style*="position: absolute" i][style*="right: 0" i]${ours},
${open} [style*="position:absolute" i][style*="right:0" i]${ours},
${open} [style*="position: fixed" i][style*="right: 0" i]${ours},
${open} [style*="position:fixed" i][style*="right:0" i]${ours} {
  right: var(${WIDTH_VAR}) !important;
  max-width: calc(100vw - var(${WIDTH_VAR})) !important;
}

#${DOCK_ROOT_ID} {
  position: fixed !important;
  top: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  z-index: 2147483646 !important;
  width: var(${WIDTH_VAR}) !important;
  max-width: 100vw !important;
  margin: 0 !important;
  border-left: 1px solid rgb(255 255 255 / 0.1) !important;
  background: #0e1218 !important;
  transform: translateX(100%);
  visibility: hidden;
  transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s linear 240ms;
}

${open} #${DOCK_ROOT_ID} {
  transform: none;
  visibility: visible;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0s;
}

#${DOCK_ROOT_ID} iframe {
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  border: 0 !important;
  background: #0e1218 !important;
  color-scheme: normal;
}

#${DOCK_ROOT_ID} [role="separator"] {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -5px;
  width: 10px;
  cursor: col-resize;
  touch-action: none;
  z-index: 1;
}

#${DOCK_ROOT_ID} [role="separator"]::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 4px;
  width: 2px;
  background: transparent;
  transition: background-color 150ms ease;
}

#${DOCK_ROOT_ID} [role="separator"]:is(:hover, :focus-visible, [data-dragging])::after {
  background: #60a5fa;
}

#${DOCK_ROOT_ID} [role="separator"]:focus-visible {
  outline: none;
}

/* While dragging, the iframe would swallow pointer events. */
html.guc-smartmail-resizing, html.guc-smartmail-resizing * {
  cursor: col-resize !important;
  user-select: none !important;
}
html.guc-smartmail-resizing #${DOCK_ROOT_ID} iframe {
  pointer-events: none !important;
}

/* Reopen tab on the right edge while the dock is closed. */
#${DOCK_TAB_ID} {
  all: initial;
  position: fixed;
  right: 0;
  top: 50%;
  z-index: 2147483646;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 8px;
  border-radius: 10px 0 0 10px;
  background: #0e1218;
  color: #e8edf4;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.3);
  font: 500 13px/1 "Segoe UI", system-ui, sans-serif;
  writing-mode: vertical-rl;
  cursor: pointer;
  transform: translateY(-50%);
  transition: padding-right 150ms ease, background-color 150ms ease;
}

#${DOCK_TAB_ID}:hover {
  padding-right: 12px;
  background: #161b23;
}

#${DOCK_TAB_ID}:focus-visible {
  outline: 2px solid #60a5fa;
  outline-offset: 2px;
}

#${DOCK_TAB_ID} span {
  display: block;
  width: 12px;
  height: 12px;
  background: #60a5fa;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='2' y='2.5' width='20' height='5.5' rx='2.75'/%3E%3Crect x='2' y='9.25' width='14' height='5.5' rx='2.75'/%3E%3Crect x='2' y='16' width='8' height='5.5' rx='2.75'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Crect x='2' y='2.5' width='20' height='5.5' rx='2.75'/%3E%3Crect x='2' y='9.25' width='14' height='5.5' rx='2.75'/%3E%3Crect x='2' y='16' width='8' height='5.5' rx='2.75'/%3E%3C/svg%3E") center / contain no-repeat;
}

${open} #${DOCK_TAB_ID} {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  #${DOCK_ROOT_ID}, ${open} #${DOCK_ROOT_ID} {
    transition: none;
  }
}
`;
