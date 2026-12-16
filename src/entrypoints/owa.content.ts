import { browser } from "wxt/browser";
import { defineContentScript } from "wxt/utils/define-content-script";
import { storage } from "wxt/utils/storage";
import { createDock } from "../dock/dock";
import { DOCK_ROOT_ID } from "../dock/layout";
import { DOCK_OPEN_KEY, DOCK_WIDTH, DOCK_WIDTH_KEY, isDockMessage } from "../dock/protocol";

/**
 * Docks SmartMail inside GUC mail: a panel on the right that squeezes the mail page to the left,
 * the way the first version of the extension did. The panel itself is the extension's own page
 * in an iframe, so it keeps full extension access and the mail page can't read it.
 */
export default defineContentScript({
  matches: ["https://mail.guc.edu.eg/owa/*"],
  excludeMatches: ["https://mail.guc.edu.eg/owa/auth/*"],
  runAt: "document_idle",
  async main(ctx) {
    // A second injection (the toolbar button re-injects after an extension update) reuses the first dock.
    if (document.getElementById(DOCK_ROOT_ID)) {
      return;
    }
    const dock = createDock({
      panelUrl: browser.runtime.getURL("/panel.html?dock=1"),
      saveOpen: (open) => void storage.setItem(DOCK_OPEN_KEY, open),
      saveWidth: (width) => void storage.setItem(DOCK_WIDTH_KEY, width)
    });

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (isDockMessage(message)) {
        dock.run(message.command);
        return Promise.resolve(true);
      }
      return undefined;
    });

    // The panel's close button posts from inside the iframe.
    const onPanelMessage = (event: MessageEvent) => {
      if (event.source === dock.frameWindow() && event.origin === new URL(browser.runtime.getURL("/")).origin && isDockMessage(event.data)) {
        dock.run(event.data.command);
      }
    };
    window.addEventListener("message", onPanelMessage);
    const onResize = () => dock.setWidth(dock.width(), false);
    window.addEventListener("resize", onResize);

    ctx.onInvalidated(() => {
      window.removeEventListener("message", onPanelMessage);
      window.removeEventListener("resize", onResize);
      dock.remove();
    });

    const [open, width] = await Promise.all([storage.getItem<boolean>(DOCK_OPEN_KEY, { fallback: true }), storage.getItem<number>(DOCK_WIDTH_KEY, { fallback: DOCK_WIDTH.default })]);
    dock.setWidth(width, false);
    if (open) {
      dock.open(false);
    }
  }
});
