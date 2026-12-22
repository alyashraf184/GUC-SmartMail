import { browser, type Browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { storage } from "wxt/utils/storage";
import { watchReminders } from "../background/reminders";
import { DOCK_MESSAGE, DOCK_OPEN_KEY, type DockCommand, type DockMessage } from "../dock/protocol";
import { OWA_ORIGIN } from "../mail/owaProtocol";

const OWA_PAGES = `${OWA_ORIGIN}/owa/*`;
const OWA_HOME = `${OWA_ORIGIN}/owa/`;

export default defineBackground(() => {
  // The toolbar button and its shortcut (Alt+Shift+M) open and close the dock inside GUC mail.
  browser.action.onClicked.addListener((tab) => {
    void toggleDock(tab);
  });
  watchReminders(() => void openDock());
});

async function toggleDock(clicked: Browser.tabs.Tab) {
  if (clicked.id !== undefined && isMailPage(clicked.url)) {
    await sendToDock(clicked.id, "toggle");
    return;
  }

  await openDock();
}

/** Goes to GUC mail (an open tab, else a new one) with the dock open. */
async function openDock() {
  await storage.setItem(DOCK_OPEN_KEY, true);
  const [existing] = await browser.tabs.query({ url: OWA_PAGES });
  if (existing?.id === undefined) {
    await browser.tabs.create({ url: OWA_HOME });
    return;
  }
  await browser.tabs.update(existing.id, { active: true });
  if (existing.windowId !== undefined) {
    await browser.windows.update(existing.windowId, { focused: true });
  }
  await sendToDock(existing.id, "open");
}

function isMailPage(url: string | undefined) {
  return Boolean(url?.startsWith(`${OWA_ORIGIN}/owa/`) && !url.startsWith(`${OWA_ORIGIN}/owa/auth/`));
}

async function sendToDock(tabId: number, command: DockCommand) {
  const message: DockMessage = { type: DOCK_MESSAGE, command };
  try {
    await browser.tabs.sendMessage(tabId, message);
  } catch {
    // The tab was open before SmartMail was installed or updated: add the dock and the page theme now, then ask again.
    try {
      await browser.scripting.executeScript({ target: { tabId }, files: ["/content-scripts/owaTheme.js", "/content-scripts/owa.js"] });
      await browser.tabs.sendMessage(tabId, { type: DOCK_MESSAGE, command: "open" } satisfies DockMessage);
    } catch {
      // Not a page the dock can run on (the sign-in page, for example).
    }
  }
}
