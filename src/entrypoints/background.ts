import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";

const PANEL_PATH = "/sidepanel.html";

export default defineBackground(() => {
  // Chrome and Edge: clicking the toolbar icon opens the side panel, and onClicked never fires.
  void browser.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);

  // Browsers without Chrome's side panel API (Opera, Opera GX) get onClicked instead:
  // open SmartMail in a narrow window, or focus the one already open.
  browser.action.onClicked.addListener(() => {
    void openPanelWindow();
  });
});

async function openPanelWindow() {
  const url = browser.runtime.getURL(PANEL_PATH);
  try {
    const [existing] = (await browser.runtime.getContexts?.({ contextTypes: ["TAB"], documentUrls: [url] })) ?? [];
    if (existing && existing.windowId !== -1) {
      await browser.windows.update(existing.windowId, { focused: true });
      return;
    }
  } catch {
    // getContexts is missing in older browsers; just open a new window.
  }
  await browser.windows.create({ url, type: "popup", width: 440, height: 860 });
}
