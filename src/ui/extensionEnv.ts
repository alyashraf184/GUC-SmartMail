import { browser } from "wxt/browser";
import { createChromeAiProvider } from "../ai/chromeAi";
import { createOpenAiCompatibleProvider } from "../ai/openAiCompatible";
import { cloudProviders, isCloudProvider } from "../ai/provider";
import { storage } from "wxt/utils/storage";
import { OwaMailSource } from "../mail/owaMailSource";
import { OWA_ORIGIN } from "../mail/owaProtocol";
import { createTabTransport } from "../mail/owaTransport";
import { REMINDERS_KEY, type ReminderPlan } from "../reminderStore";
import { createIndexedDbDigestCache } from "../store/digestCache";
import { createIndexedDbMailCache } from "../store/mailCache";
import { createIndexedDbPanelStore } from "../store/panelStore";
import { PAGE_THEME_KEY } from "../themePreference";
import type { MailTabState, PanelEnv } from "./env";
import { apiKeyFor, placeLegacyKey, withDefaults, type AiSettings, type ApiKeys, type PanelSettings } from "./settings";

const OWA_TAB_PATTERN = `${OWA_ORIGIN}/owa/*`;
const OWA_HOME = `${OWA_ORIGIN}/owa/`;

type SyncedSettings = Omit<PanelSettings, "ai"> & { ai: Omit<AiSettings, "apiKeys"> };

const API_KEYS = "local:aiApiKeys";
/** Before each provider had its own key. */
const LEGACY_API_KEY = "local:aiApiKey";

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
        // API keys live in local storage only; everything else syncs across the user's browsers.
        const [synced, storedKeys, legacyKey] = await Promise.all([
          storage.getItem<SyncedSettings>("sync:settings"),
          storage.getItem<ApiKeys>(API_KEYS),
          storage.getItem<string>(LEGACY_API_KEY)
        ]);
        let apiKeys = storedKeys ?? {};
        if (legacyKey !== null) {
          apiKeys = { ...placeLegacyKey(legacyKey, synced?.ai?.provider), ...apiKeys };
          await storage.setItem(API_KEYS, apiKeys);
          await storage.removeItem(LEGACY_API_KEY);
        }
        const base = withDefaults({ profile: synced?.profile, scanLimit: synced?.scanLimit, remind: synced?.remind });
        return { ...base, ai: { ...base.ai, ...synced?.ai, apiKeys } };
      },
      async save(settings) {
        const { apiKeys, ...ai } = settings.ai;
        await Promise.all([storage.setItem<SyncedSettings>("sync:settings", { ...settings, ai }), storage.setItem(API_KEYS, apiKeys)]);
      }
    },

    syncMeta: {
      async getLastSyncedAt() {
        return (await storage.getItem<number>("local:lastSyncedAt")) ?? undefined;
      },
      async setLastSyncedAt(at) {
        await storage.setItem("local:lastSyncedAt", at);
      },
      async getMailbox() {
        return (await storage.getItem<string>("local:mailbox")) ?? undefined;
      },
      async setMailbox(mailbox) {
        await storage.setItem("local:mailbox", mailbox ?? null);
      }
    },

    async saveTheme(choice) {
      await storage.setItem(PAGE_THEME_KEY, choice);
    },

    digestCache: createIndexedDbDigestCache(),

    panelStore: createIndexedDbPanelStore(),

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
        apiKey: apiKeyFor(ai),
        model: ai.model,
        hasPermission: () => browser.permissions.contains({ origins: [origin] })
      });
    },

    requestAiPermission(ai) {
      return isCloudProvider(ai.provider) ? browser.permissions.request({ origins: [cloudProviders[ai.provider].origin] }) : Promise.resolve(true);
    },

    reminders: {
      async save(plan) {
        // Saving the same dates again would only wake the background script for nothing.
        const saved = await storage.getItem<ReminderPlan>(REMINDERS_KEY);
        if (JSON.stringify(saved) !== JSON.stringify(plan)) {
          await storage.setItem(REMINDERS_KEY, plan);
        }
      },
      allow() {
        return browser.permissions.request({ permissions: ["notifications"] });
      }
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
