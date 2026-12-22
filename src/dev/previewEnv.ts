import type { MailSource } from "../mail/mailSource";
import { OwaServiceError } from "../mail/owaProtocol";
import type { ReminderPlan } from "../reminderStore";
import { createMemoryDigestCache } from "../store/digestCache";
import { createMemoryMailCache } from "../store/mailCache";
import { createMemoryPanelStore } from "../store/panelStore";
import type { MailMessage } from "../types";
import type { MailTabState, PanelEnv } from "../ui/env";
import { withDefaults, type PanelSettings } from "../ui/settings";
import { createSampleAiProvider } from "./sampleAi";
import { createSampleMail } from "./sampleMail";

export type PreviewScenario = "connected" | "signedOut" | "missing" | "sessionExpired";

const SETTINGS_KEY = "smartmail-preview:settings";
const SYNCED_KEY = "smartmail-preview:lastSyncedAt";
/** dock.html, the mock mail page around the preview, listens for this. */
export const PREVIEW_THEME_KEY = "smartmail-preview:pageTheme";

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

/** A slow, fake OWA so loading states and Stop can be seen in the browser. */
class SampleMailSource implements MailSource {
  constructor(
    private readonly mail: MailMessage[],
    private readonly expired: boolean,
    private readonly pace: number
  ) {}

  async listRecent({ limit, signal }: { limit: number; signal?: AbortSignal }) {
    await wait(400 * this.pace, signal);
    if (this.expired) {
      throw new OwaServiceError("Session expired", "SessionExpired");
    }
    return this.mail.slice(0, limit).map(({ body: _body, ...header }) => header);
  }

  async getBodies(ids: string[], options: { signal?: AbortSignal; onBatch?: (done: number, total: number) => void } = {}) {
    const result = new Map<string, MailMessage>();
    for (let start = 0; start < ids.length; start += 4) {
      await wait(350 * this.pace, options.signal);
      ids.slice(start, start + 4).forEach((id) => {
        const message = this.mail.find((entry) => entry.id === id);
        if (message) {
          result.set(id, message);
        }
      });
      options.onBatch?.(Math.min(start + 4, ids.length), ids.length);
    }
    return result;
  }
}

/** `lastVisitHoursAgo` pretends the student was here before, so "Since you last looked" has something to say. */
export function createPreviewEnv({
  lastVisitHoursAgo,
  pace = 1,
  mail = createSampleMail()
}: { lastVisitHoursAgo?: number; /** 1 is slow enough to see loading states; tests use less. */ pace?: number; /** Newest first. */ mail?: MailMessage[] } = {}) {
  let scenario: PreviewScenario = "connected";
  const panelStore = createMemoryPanelStore();
  if (lastVisitHoursAgo !== undefined) {
    void panelStore.set("visit", { seenAt: Date.now() - lastVisitHoursAgo * 36e5 });
  }
  const savedPlan: { current?: ReminderPlan } = {};
  const listeners = new Set<() => void>();

  const env: PanelEnv = {
    async findMailTab(): Promise<MailTabState> {
      if (scenario === "missing") {
        return { status: "missing" };
      }
      return scenario === "signedOut" ? { status: "signedOut", tabId: 1 } : { status: "connected", tabId: 1 };
    },
    async openMailTab() {
      window.open("https://mail.guc.edu.eg/owa/", "_blank", "noopener");
    },
    createSource() {
      return new SampleMailSource(mail, scenario === "sessionExpired", pace);
    },
    cache: createMemoryMailCache(),
    settings: {
      async load() {
        return withDefaults(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<PanelSettings> | null);
      },
      async save(settings) {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      }
    },
    syncMeta: {
      async getLastSyncedAt() {
        return Number(localStorage.getItem(SYNCED_KEY)) || undefined;
      },
      async setLastSyncedAt(at) {
        localStorage.setItem(SYNCED_KEY, String(at));
      },
      async getMailbox() {
        return undefined;
      },
      async setMailbox() {
        // The sample mail always belongs to the same made-up student.
      }
    },
    async saveTheme(choice) {
      localStorage.setItem(PREVIEW_THEME_KEY, choice ?? "system");
    },
    digestCache: createMemoryDigestCache(),
    panelStore,
    createAiProvider(ai) {
      return ai.provider === "off" ? null : createSampleAiProvider(ai, 500 * pace);
    },
    async requestAiPermission() {
      return true;
    },
    reminders: {
      async save(plan) {
        savedPlan.current = plan;
      },
      async allow() {
        return true;
      }
    },
    async openUrl(url) {
      window.open(url, "_blank", "noopener");
    },
    shortcut: {
      async get() {
        return "Alt+Shift+M";
      },
      change() {
        // The preview has no browser shortcut page.
      }
    },
    onMailTabChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };

  return {
    env,
    /** What the extension's background script would have been given. */
    savedPlan,
    setScenario(next: PreviewScenario) {
      scenario = next;
      listeners.forEach((listener) => listener());
    }
  };
}
