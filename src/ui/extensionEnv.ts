import { browser } from "wxt/browser";
import { createChromeAiProvider } from "../ai/chromeAi";
import { createOpenAiCompatibleProvider } from "../ai/openAiCompatible";
import { cloudProviders, isCloudProvider } from "../ai/provider";
import { storage } from "wxt/utils/storage";
import { OwaMailSource } from "../mail/owaMailSource";
import { OWA_ORIGIN } from "../mail/owaProtocol";
import { createTabTransport } from "../mail/owaTransport";
import { createIndexedDbDigestCache } from "../store/digestCache";
import { createIndexedDbMailCache } from "../store/mailCache";
import { PAGE_THEME_KEY } from "../themePreference";
import type { MailTabState, PanelEnv } from "./env";
import { withDefaults, type AiSettings, type PanelSettings } from "./settings";

const OWA_TAB_PATTERN = `${OWA_ORIGIN}/owa/*`;
const OWA_HOME = `${OWA_ORIGIN}/owa/`;

type SyncedSettings = Omit<PanelSettings, "ai"> & { ai: Omit<AiSettings, "apiKey"> };

export function createExtensionEnv(): PanelEnv {
  return {
    async findMailTab(): Promise<MailTabState> {
      const tabs = (await browser.tabs.query({ url: OWA_TAB_PATTERN })).filter((tab) => tab.id !== undefined);
      if (tabs.length === 0) {
        return { status: "missing" };
      }

      const [focused] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      const best = tabs.find((tab) => tab.id === focused?.id) ?? [...tabs].sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]!;
      const tabId = best.id!;
      return /\/owa\/auth\//i.test(best.url ?? "") ? { status: "signedOut", tabId } : { status: "connected", tabId };
    },

    async openMailTab(tabId) {
      if (tabId !== undefined) {
        const tab = await browser.tabs.update(tabId, { active: true });
        if (tab?.windowId !== undefined) {
          await browser.windows.update(tab.windowId, { focused: true });
        }
        return;
      }
      await browser.tabs.create({ url: OWA_HOME });
    },

    createSource(tabId) {
      return new OwaMailSource(createTabTransport(tabId));
    },

    cache: createIndexedDbMailCache(),

    settings: {
      async load() {
        // The API key lives in local storage only; everything else syncs across the user's browsers.
        const [synced, apiKey] = await Promise.all([
          storage.getItem<SyncedSettings>("sync:settings"),
          storage.getItem<string>("local:aiApiKey", { fallback: "" })
        ]);
        const base = withDefaults({ profile: synced?.profile, scanLimit: synced?.scanLimit });
        return { ...base, ai: { ...base.ai, ...synced?.ai, apiKey } };
      },
      async save(settings) {
        const { apiKey, ...ai } = settings.ai;
        await Promise.all([
          storage.setItem<SyncedSettings>("sync:settings", { ...settings, ai }),
          storage.setItem("local:aiApiKey", apiKey)
        ]);
      }
    },

    syncMeta: {
      async getLastSyncedAt() {
        return (await storage.getItem<number>("local:lastSyncedAt")) ?? undefined;
      },
      async setLastSyncedAt(at) {
        await storage.setItem("local:lastSyncedAt", at);
      }
    },

    async saveTheme(choice) {
      await storage.setItem(PAGE_THEME_KEY, choice);
    },

    digestCache: createIndexedDbDigestCache(),

    createAiProvider(ai) {
      if (ai.provider === "off") {
        return null;
      }
      if (ai.provider === "chrome") {
        return createChromeAiProvider();
      }
      const origin = cloudProviders[ai.provider].origin;
      return createOpenAiCompatibleProvider({
        provider: ai.provider,
        apiKey: ai.apiKey,
        model: ai.model,
        hasPermission: () => browser.permissions.contains({ origins: [origin] })
      });
    },

    requestAiPermission(ai) {
      return isCloudProvider(ai.provider) ? browser.permissions.request({ origins: [cloudProviders[ai.provider].origin] }) : Promise.resolve(true);
    },

    async openUrl(url) {
      await browser.tabs.create({ url });
    },

    shortcut: {
      async get() {
        const commands = await browser.commands.getAll();
        const command = commands.find((entry) => entry.name === "_execute_action" || entry.name === "_execute_sidebar_action");
        return command?.shortcut || null;
      },
      change() {
        void browser.tabs.create({ url: "chrome://extensions/shortcuts" });
      }
    },

    onMailTabChange(listener) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const notify = () => {
        clearTimeout(timer);
        timer = setTimeout(listener, 250);
      };
      browser.tabs.onUpdated.addListener(notify);
      browser.tabs.onRemoved.addListener(notify);
      browser.tabs.onActivated.addListener(notify);
      return () => {
        clearTimeout(timer);
        browser.tabs.onUpdated.removeListener(notify);
        browser.tabs.onRemoved.removeListener(notify);
        browser.tabs.onActivated.removeListener(notify);
      };
    }
  };
}
