import { useCallback, useEffect, useState } from "react";
import type { MailTabState, PanelEnv } from "./env";
import type { PanelSettings } from "./settings";

export function useSettings(env: PanelEnv) {
  const [settings, setSettings] = useState<PanelSettings | null>(null);

  useEffect(() => {
    let active = true;
    void env.settings.load().then((loaded) => {
      if (active) {
        setSettings(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, [env]);

  const saveSettings = useCallback(
    async (next: PanelSettings) => {
      setSettings(next);
      await env.settings.save(next);
    },
    [env]
  );

  return { settings, saveSettings };
}

export type MailTabView = MailTabState | { status: "checking" };

export function useMailTab(env: PanelEnv) {
  const [mailTab, setMailTab] = useState<MailTabView>({ status: "checking" });

  const refresh = useCallback(async () => {
    try {
      setMailTab(await env.findMailTab());
    } catch {
      setMailTab({ status: "missing" });
    }
  }, [env]);

  useEffect(() => {
    void refresh();
    return env.onMailTabChange(() => void refresh());
  }, [env, refresh]);

  return { mailTab, refreshMailTab: refresh };
}

/** Current time, refreshed every `intervalMs` so relative labels stay correct. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
