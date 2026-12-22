import { useCallback, useEffect, useMemo, useState } from "react";
import { AiError, type AiAvailability, type AiProvider } from "../ai/provider";
import type { PanelEnv } from "./env";
import { apiKeyFor, type AiSettings } from "./settings";

export type AiState = {
  provider: AiProvider | null;
  availability: AiAvailability | "checking" | "off";
  /** True when a click on an AI button can lead somewhere. */
  usable: boolean;
  /** Asks for permission if the provider needs it. Call it first in a click handler: browsers require the click. */
  permit(): Promise<boolean>;
  /** Looks at the provider again after an error or a model download. */
  recheck(): Promise<void>;
};

/** The chosen AI provider and whether it can answer. The brief, questions and reply drafts share it. */
export function useAi(env: PanelEnv, ai: AiSettings): AiState {
  const provider = useMemo(() => env.createAiProvider(ai), [env, ai.provider, ai.model, apiKeyFor(ai)]);
  const [availability, setAvailability] = useState<AiAvailability | "checking" | "off">(provider ? "checking" : "off");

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

  const permit = useCallback(async () => {
    if (typeof availability === "object" && availability.status === "needsPermission") {
      if (!(await env.requestAiPermission(ai))) {
        return false;
      }
      setAvailability({ status: "ready" });
    }
    return true;
  }, [ai, availability, env]);

  const usable = typeof availability === "object" && availability.status !== "unavailable" && availability.status !== "needsKey";
  return useMemo(() => ({ provider, availability, usable, permit, recheck }), [provider, availability, usable, permit, recheck]);
}

export const NO_PERMISSION = "SmartMail needs permission to contact the AI provider. Try again and allow it.";

/** What to tell the student when an AI request fails. */
export function describeAiError(error: unknown, fallback: string) {
  return error instanceof AiError || error instanceof Error ? error.message : fallback;
}

/** Errors that mean the provider's state changed, so its status has to be checked again. */
export function changesAvailability(error: unknown) {
  return error instanceof AiError && (error.code === "BadKey" || error.code === "Unavailable");
}
