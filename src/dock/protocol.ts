/** Messages between the toolbar button (background), the dock (content script) and the panel (iframe). */

export const DOCK_MESSAGE = "smartmail:dock" as const;

export type DockCommand = "toggle" | "open" | "close";

export type DockMessage = { type: typeof DOCK_MESSAGE; command: DockCommand };

export function isDockMessage(value: unknown): value is DockMessage {
  const message = value as Partial<DockMessage> | null;
  return message?.type === DOCK_MESSAGE && (message.command === "toggle" || message.command === "open" || message.command === "close");
}

/** Where the dock remembers whether it is open and how wide it is. */
export const DOCK_OPEN_KEY = "local:dockOpen";
export const DOCK_WIDTH_KEY = "local:dockWidth";

export const DOCK_WIDTH = { default: 420, min: 340, max: 760 } as const;

/** Keeps the dock between its limits and leaves the mail page at least 480px. */
export function clampDockWidth(width: number, viewport: number) {
  const roomForPage = viewport < 900 ? 0 : 480;
  const max = Math.max(DOCK_WIDTH.min, Math.min(DOCK_WIDTH.max, viewport - roomForPage));
  return Math.round(Math.min(Math.max(Number.isFinite(width) ? width : DOCK_WIDTH.default, DOCK_WIDTH.min), max));
}
