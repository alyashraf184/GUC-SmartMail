import { useCallback, useEffect, useReducer, useRef } from "react";
import { isOtherMailbox, mailboxOf } from "../mail/mailbox";
import { OwaServiceError } from "../mail/owaProtocol";
import { syncRecentMail } from "../mail/sync";
import type { MailMessage } from "../types";
import type { PanelEnv } from "./env";
import { describeSyncError, initialSyncState, isAbortError, syncReducer } from "./syncState";
import type { Presence } from "./usePresence";

/** Coming back to the tab checks for new mail when the last check is older than this. */
export const REFRESH_AFTER_MS = 5 * 60_000;
/** Opening the sidebar always checks, except right after a check: the first slide-in counts as an opening too. */
const JUST_CHECKED_MS = 3000;

/** Situations the start screen explains by itself, so an automatic check doesn't add an error. */
const waitingForUser = new Set(["NoMailTab", "SignedOut"]);

/**
 * Owns the scan lifecycle: one AbortController per run, so stale results can never land.
 *
 * It checks for mail every time the sidebar opens and when the student comes back to it, never on a
 * timer: a request every few minutes would keep a forgotten GUC mail session signed in forever.
 */
export function useMailSync(
  env: PanelEnv,
  { limit, connected, presence, onOtherMailbox }: { limit: number; connected: boolean; presence: Presence; onOtherMailbox: () => void }
) {
  const [state, dispatch] = useReducer(syncReducer, initialSyncState);
  const controllerRef = useRef<AbortController | null>(null);
  const checkedAt = useRef(0);
  const { present, openings } = presence;
  const seenOpenings = useRef(openings);
  const otherMailbox = useRef(onOtherMailbox);
  otherMailbox.current = onOtherMailbox;

  const sync = useCallback(
    async ({ auto = false }: { auto?: boolean } = {}) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      checkedAt.current = Date.now();
      dispatch({ type: "started" });

      try {
        const tab = await env.findMailTab();
        if (tab.status === "missing") {
          throw new OwaServiceError("No GUC mail tab is open", "NoMailTab");
        }
        if (tab.status === "signedOut") {
          throw new OwaServiceError("The GUC mail tab is on the sign-in page", "SignedOut");
        }

        let stats = { fetched: 0, fromCache: 0 };
        const messages = await syncRecentMail(env.createSource(tab.tabId), env.cache, {
          limit,
          signal: controller.signal,
          // Saved mail appears only now that the listing has shown whose mailbox this is.
          onListed: async (headers) => {
            if (await claimMailbox(env, headers)) {
              otherMailbox.current();
              dispatch({ type: "cleared" });
              dispatch({ type: "started" });
            }
            const [saved, lastSyncedAt] = await Promise.all([env.cache.getRecent(limit), env.syncMeta.getLastSyncedAt()]);
            if (!controller.signal.aborted) {
              dispatch({ type: "cacheLoaded", messages: saved, lastSyncedAt });
            }
          },
          onProgress: (progress) => {
            if (progress.phase === "done") {
              stats = { fetched: progress.fetched, fromCache: progress.fromCache };
            } else if (!controller.signal.aborted) {
              dispatch({ type: "progress", progress });
            }
          }
        });

        if (controller.signal.aborted) {
          return;
        }
        const at = Date.now();
        await env.syncMeta.setLastSyncedAt(at);
        dispatch({ type: "succeeded", messages, at, stats });
      } catch (error) {
        if (controllerRef.current !== controller) {
          return;
        }
        if (isAbortError(error) || controller.signal.aborted) {
          dispatch({ type: "stopped" });
        } else if (auto && error instanceof OwaServiceError && waitingForUser.has(error.code)) {
          dispatch({ type: "waiting" });
        } else {
          dispatch({ type: "failed", error: describeSyncError(error) });
        }
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [env, limit]
  );

  useEffect(() => {
    if (connected) {
      void sync({ auto: true });
    }
    return () => controllerRef.current?.abort();
  }, [connected, sync]);

  useEffect(() => {
    if (!connected || !present) {
      return;
    }
    const refresh = () => {
      if (Date.now() - checkedAt.current > REFRESH_AFTER_MS) {
        void sync({ auto: true });
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [connected, present, sync]);

  useEffect(() => {
    const opened = openings !== seenOpenings.current;
    seenOpenings.current = openings;
    if (opened && connected && !controllerRef.current && Date.now() - checkedAt.current > JUST_CHECKED_MS) {
      void sync({ auto: true });
    }
  }, [connected, openings, sync]);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    dispatch({ type: "stopped" });
  }, []);

  /** Stops any scan and forgets all stored mail. */
  const clear = useCallback(async () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    checkedAt.current = Date.now();
    await forgetMail(env);
    dispatch({ type: "cleared" });
  }, [env]);

  return { state, sync, stop, clear };
}

/** Everything saved about one person's mail. Settings and API keys are not about the mail, so they stay. */
async function forgetMail(env: PanelEnv) {
  await Promise.all([env.cache.clear(), env.digestCache.clear(), env.panelStore.clear(), env.syncMeta.setMailbox(undefined), env.syncMeta.setLastSyncedAt(0), env.reminders.save({ notify: false, reminders: [] })]);
}

/** Remembers whose mail is saved here, and deletes it when someone else signed in. True when that happened. */
async function claimMailbox(env: PanelEnv, headers: MailMessage[]) {
  const listed = headers.map((header) => header.id);
  const [savedMailbox, [newest], shared] = await Promise.all([env.syncMeta.getMailbox(), env.cache.getRecent(1), env.cache.getMany(listed)]);
  const isOther = isOtherMailbox({ listed, savedMailbox: savedMailbox ?? mailboxOf(newest?.id), savedCount: newest ? 1 : 0, sharedCount: shared.size });
  if (isOther) {
    await forgetMail(env);
  }
  const mailbox = mailboxOf(listed[0]);
  if (mailbox && (isOther || mailbox !== savedMailbox)) {
    await env.syncMeta.setMailbox(mailbox);
  }
  return isOther;
}
