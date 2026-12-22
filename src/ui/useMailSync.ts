import { useCallback, useEffect, useReducer, useRef } from "react";
import { OwaServiceError } from "../mail/owaProtocol";
import { syncRecentMail } from "../mail/sync";
import type { PanelEnv } from "./env";
import { describeSyncError, initialSyncState, isAbortError, syncReducer } from "./syncState";

/** Owns the scan lifecycle: one AbortController per run, so stale results can never land. */
export function useMailSync(env: PanelEnv, cachedLimit: number) {
  const [state, dispatch] = useReducer(syncReducer, initialSyncState);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([env.cache.getRecent(cachedLimit), env.syncMeta.getLastSyncedAt()])
      .then(([messages, lastSyncedAt]) => {
        if (active) {
          dispatch({ type: "cacheLoaded", messages, lastSyncedAt });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [env, cachedLimit]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const sync = useCallback(
    async (limit: number) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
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
        dispatch(isAbortError(error) || controller.signal.aborted ? { type: "stopped" } : { type: "failed", error: describeSyncError(error) });
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [env]
  );

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    dispatch({ type: "stopped" });
  }, []);

  /** Stops any scan and forgets all stored mail. */
  const clear = useCallback(async () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    await Promise.all([env.cache.clear(), env.digestCache.clear(), env.panelStore.clear()]);
    await env.syncMeta.setLastSyncedAt(0);
    dispatch({ type: "cleared" });
  }, [env]);

  return { state, sync, stop, clear };
}
