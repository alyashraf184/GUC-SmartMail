import { useCallback, useEffect, useRef, useState } from "react";
import { digestCacheKey, generateBrief, type Brief, type BriefProgress, type EmailDigest } from "../ai/brief";
import type { AiProvider } from "../ai/provider";
import { indexThreads, type Conversation } from "../services/threads";
import type { PanelEnv } from "./env";
import { isAbortError } from "./syncState";
import { changesAvailability, describeAiError, NO_PERMISSION, type AiState } from "./useAi";

export type BriefState =
  | { phase: "idle" }
  | { phase: "running"; progress: BriefProgress }
  | { phase: "ready" }
  | { phase: "stopped" }
  | { phase: "error"; message: string };

export function useBrief(env: PanelEnv, ai: AiState) {
  const [state, setState] = useState<BriefState>({ phase: "idle" });
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loaded, setLoaded] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  // The last brief comes back after a page reload, until a new one replaces it.
  useEffect(() => {
    let active = true;
    void env.panelStore
      .get("brief")
      .catch(() => undefined)
      .then((stored) => {
        if (active) {
          setBrief((current) => current ?? stored ?? null);
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [env]);

  const generate = useCallback(
    /** `since` is set when the emails are the ones that arrived after the student last looked. */
    async (items: Conversation[], since?: number) => {
      const { provider, permit, recheck, availability } = ai;
      if (!provider || items.length === 0) {
        return;
      }
      // Must run first, straight from the click: the permission prompt needs the user gesture.
      if (!(await permit())) {
        setState({ phase: "error", message: NO_PERMISSION });
        return;
      }

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({ phase: "running", progress: { phase: "summarizing", done: 0, total: 0 } });

      try {
        const written = await generateBrief({
          items,
          provider,
          cache: env.digestCache,
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) {
              setState({ phase: "running", progress });
            }
          }
        });
        if (controllerRef.current === controller) {
          const result: Brief = since === undefined ? written : { ...written, since };
          setBrief(result);
          setState({ phase: "ready" });
          void env.panelStore.set("brief", result).catch(() => undefined);
          if (typeof availability === "object" && availability.status !== "ready") {
            void recheck();
          }
        }
      } catch (error) {
        if (controllerRef.current !== controller) {
          return;
        }
        if (isAbortError(error) || controller.signal.aborted) {
          setState({ phase: "stopped" });
        } else {
          setState({ phase: "error", message: describeAiError(error, "The AI brief failed.") });
          if (changesAvailability(error)) {
            void recheck();
          }
        }
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [ai, env]
  );

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState({ phase: "stopped" });
  }, []);

  /** Drops the brief on screen, after "Clear stored mail" emptied the store. */
  const forget = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setBrief(null);
    setState({ phase: "idle" });
  }, []);

  return { state, brief, loaded, generate, stop, forget };
}

/**
 * The AI's reading of every conversation it has seen, by thread: from the brief on screen and from
 * the summaries saved by earlier ones. A conversation with a new reply is left out until it is read again.
 */
export function useDigests(env: PanelEnv, provider: AiProvider | null, conversations: Conversation[], brief: Brief | null) {
  const [digests, setDigests] = useState<Map<string, EmailDigest>>(new Map());

  useEffect(() => {
    let active = true;
    void (async () => {
      const found = new Map<string, EmailDigest>();
      const index = indexThreads(conversations);
      brief?.digests.forEach((digest) => {
        const conversation = index.get(digest.id);
        if (conversation?.id === digest.id && digest.fromAi) {
          found.set(conversation.threadId, digest);
        }
      });
      if (provider) {
        const keys = new Map(conversations.map((conversation) => [digestCacheKey(provider, conversation), conversation]));
        const saved = await env.digestCache.getMany([...keys.keys()]).catch(() => new Map<string, EmailDigest>());
        saved.forEach((digest, key) => found.set(keys.get(key)!.threadId, digest));
      }
      if (active) {
        setDigests(found);
      }
    })();
    return () => {
      active = false;
    };
  }, [env, provider, conversations, brief]);

  return digests;
}
