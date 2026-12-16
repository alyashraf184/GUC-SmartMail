import { browser } from "wxt/browser";
import "../../ui/tokens.css";
import "./popup.css";

const PANEL_PATH = "/sidepanel.html";

type SidePanelApi = { open(options: { windowId: number }): Promise<void> };

const sidePanel = (globalThis as { chrome?: { sidePanel?: Partial<SidePanelApi> } }).chrome?.sidePanel;

void showShortcut();

// Opera 135+ may ship Chrome's side panel API; where it does, one click opens SmartMail directly.
const openSidebar = document.querySelector<HTMLButtonElement>("[data-open-sidebar]")!;
if (typeof sidePanel?.open === "function") {
  openSidebar.hidden = false;
  openSidebar.addEventListener("click", async () => {
    try {
      const current = await browser.windows.getCurrent();
      await sidePanel.open!({ windowId: current.id! });
      window.close();
    } catch {
      openSidebar.hidden = true;
    }
  });
}

document.querySelector("[data-shortcuts]")!.addEventListener("click", () => {
  void browser.tabs.create({ url: "chrome://extensions/shortcuts" }).then(() => window.close(), () => undefined);
});

document.querySelector("[data-window]")!.addEventListener("click", async () => {
  await browser.windows.create({ url: browser.runtime.getURL(PANEL_PATH), type: "popup", width: 420, height: 860 });
  window.close();
});

/** Shows the shortcut the user actually has, which may differ from the suggested Alt+Shift+M. */
async function showShortcut() {
  const holder = document.querySelector<HTMLElement>("[data-shortcut]")!;
  const missing = document.querySelector<HTMLElement>("[data-shortcut-missing]")!;
  try {
    const commands = await browser.commands.getAll();
    const command = commands.find((entry) => entry.name === "_execute_sidebar_action" || entry.name === "_execute_action");
    if (!command) {
      return;
    }
    if (!command.shortcut) {
      holder.hidden = true;
      missing.hidden = false;
      return;
    }
    holder.replaceChildren(
      ...command.shortcut.split("+").flatMap((key, index) => {
        const kbd = document.createElement("kbd");
        kbd.textContent = key;
        return index === 0 ? [kbd] : [document.createTextNode(" "), kbd];
      })
    );
  } catch {
    // Keep the suggested shortcut from the markup.
  }
}
