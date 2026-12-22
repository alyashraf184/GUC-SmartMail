import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { generateBrief, selectLatest, type Brief, type BriefProgress } from "../ai/brief";
import { AiError, type AiAvailability } from "../ai/provider";
import type { SmartMailItem } from "../types";
import type { PanelEnv } from "./env";
import { isAbortError } from "./syncState";
import { apiKeyFor, type AiSettings } from "./settings";

export type BriefState =
  | { phase: "idle" }
  | { phase: "running"; progress: BriefProgress }
  | { phase: "ready" }
  | { phase: "stopped" }
  | { phase: "error"; message: string };

export function useBrief(env: PanelEnv, ai: AiSettings) {
  const provider = useMemo(() => env.createAiProvider(ai), [env, ai.provider, ai.model, apiKeyFor(ai)]);
  const [availability, setAvailability] = useState<AiAvailability | "checking" | "off">(provider ? "checking" : "off");
  const [state, setState] = useState<BriefState>({ phase: "idle" });
  const [brief, setBrief] = useState<Brief | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const recheck = useCallback(async () => {
    if (!provider) {
      setAvailability("off");
      return;
    }
    setAvailability("checking");
    setAvailability(await provider.availability().catch((): AiAvailability => ({ status: "unavailable", reason: "Couldn't check the AI provider." })));
  }, [provider]);

  useEffect(() => {
    void recheck();
  }, [recheck]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  // The last brief comes back after a page reload, until a new one replaces it.
  useEffect(() => {
    let active = true;
    void env.panelStore.get("brief").then((stored) => {
      if (active && stored) {
        setBrief((current) => current ?? stored);
      }
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [env]);

  const generate = useCallback(
    async (items: SmartMailItem[], count: number) => {
      if (!provider) {
        return;
      }
      // Must run first, straight from the click: the permission prompt needs the user gesture.
      if (typeof availability === "object" && availability.status === "needsPermission") {
        const granted = await env.requestAiPermission(ai);
        if (!granted) {
          setState({ phase: "error", message: "SmartMail needs permission to contact the AI provider. Press Generate again to allow it." });
          return;
        }
        setAvailability({ status: "ready" });
      }

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setState({ phase: "running", progress: { phase: "summarizing", done: 0, total: 0 } });

      try {
        const result = await generateBrief({
          items: selectLatest(items, count),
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
          setState({ phase: "error", message: error instanceof AiError || error instanceof Error ? error.message : "The AI brief failed." });
          if (error instanceof AiError && (error.code === "BadKey" || error.code === "Unavailable")) {
            void recheck();
          }
        }
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      }
    },
    [ai, availability, env, provider, recheck]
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

  return { provider, availability, state, brief, generate, stop, forget };
}
