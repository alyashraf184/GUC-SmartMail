import { DOCK_ROOT_ID, DOCK_TAB_ID, layoutCss, OPEN_CLASS, WIDTH_VAR } from "./layout";
import { clampDockWidth, DOCK_WIDTH, type DockCommand } from "./protocol";

const STYLE_ID = "guc-smartmail-dock-style";

/** Builds the dock in the current page: the panel frame on the right, a resize edge and a reopen tab. */
export type DockDeps = {
  /** The panel page the iframe loads. */
  panelUrl: string;
  /** Remembers the open state and width between visits. */
  saveOpen(open: boolean): void;
  saveWidth(width: number): void;
};

export function createDock({ panelUrl, saveOpen, saveWidth }: DockDeps) {
  const html = document.documentElement;
  let width: number = DOCK_WIDTH.default;
  let frame: HTMLIFrameElement | null = null;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = layoutCss;

  const root = document.createElement("aside");
  root.id = DOCK_ROOT_ID;
  root.setAttribute("aria-label", "GUC SmartMail");

  const handle = document.createElement("div");
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.setAttribute("aria-label", "Resize SmartMail");
  handle.setAttribute("aria-valuemin", String(DOCK_WIDTH.min));
  handle.setAttribute("aria-valuemax", String(DOCK_WIDTH.max));
  handle.tabIndex = 0;
  handle.title = "Drag to resize SmartMail";
  root.append(handle);

  const tab = document.createElement("button");
  tab.id = DOCK_TAB_ID;
  tab.type = "button";
  tab.title = "Open SmartMail (Alt+Shift+M)";
  tab.append(Object.assign(document.createElement("span"), { ariaHidden: "true" }), "SmartMail");
  tab.addEventListener("click", () => open(true));

  html.append(style, root, tab);

  function setWidth(next: number, persist = true) {
    width = clampDockWidth(next, window.innerWidth);
    html.style.setProperty(WIDTH_VAR, `${width}px`);
    handle.setAttribute("aria-valuenow", String(width));
    if (persist) {
      saveWidth(width);
    }
  }

  function open(persist = true) {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.title = "GUC SmartMail";
      // Browsers block these inside a frame from another site unless the page hands them over:
      // Chrome's built-in AI (the default provider) and copying text to the clipboard.
      frame.allow = "language-model; clipboard-write";
      frame.src = panelUrl;
      root.append(frame);
    }
    html.classList.add(OPEN_CLASS);
    root.removeAttribute("inert");
    if (persist) {
      saveOpen(true);
    }
  }

  function close(persist = true) {
    html.classList.remove(OPEN_CLASS);
    root.setAttribute("inert", "");
    if (persist) {
      saveOpen(false);
    }
  }

  // Drag the left edge to resize; arrow keys work too.
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    handle.dataset.dragging = "";
    html.classList.add("guc-smartmail-resizing");
  });
  handle.addEventListener("pointermove", (event) => {
    if (handle.dataset.dragging !== undefined) {
      setWidth(window.innerWidth - event.clientX, false);
    }
  });
  const endDrag = () => {
    if (handle.dataset.dragging === undefined) {
      return;
    }
    delete handle.dataset.dragging;
    html.classList.remove("guc-smartmail-resizing");
    setWidth(width);
  };
  handle.addEventListener("pointerup", endDrag);
  handle.addEventListener("pointercancel", endDrag);
  handle.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 60 : 20;
    const next =
      event.key === "ArrowLeft" ? width + step : event.key === "ArrowRight" ? width - step : event.key === "Home" ? DOCK_WIDTH.min : event.key === "End" ? DOCK_WIDTH.max : undefined;
    if (next !== undefined) {
      event.preventDefault();
      setWidth(next);
    }
  });

  close(false);

  return {
    open,
    setWidth,
    width: () => width,
    frameWindow: () => frame?.contentWindow ?? null,
    run(command: DockCommand) {
      const isOpen = html.classList.contains(OPEN_CLASS);
      if (command === "open" || (command === "toggle" && !isOpen)) {
        open();
      } else {
        close();
      }
    },
    remove() {
      html.classList.remove(OPEN_CLASS, "guc-smartmail-resizing");
      html.style.removeProperty(WIDTH_VAR);
      style.remove();
      root.remove();
      tab.remove();
    }
  };
}
