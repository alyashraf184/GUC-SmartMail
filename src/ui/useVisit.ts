import { useCallback, useEffect, useRef, useState } from "react";
import { nextVisit, type Visit } from "../services/visit";
import type { PanelEnv } from "./env";

/** Keeps track of when the student last looked. `now` ticks every minute, which keeps the visit alive. */
export function useVisit(env: PanelEnv, present: boolean, now: number) {
  const [visit, setVisit] = useState<Visit | undefined>(undefined);
  const current = useRef<Visit | undefined>(undefined);
  const loaded = useRef(false);

  useEffect(() => {
    if (!present) {
      return;
    }
    let active = true;
    void (async () => {
      const stored = loaded.current ? current.current : await env.panelStore.get("visit").catch(() => undefined);
      if (!active) {
        return;
      }
      loaded.current = true;
      const next = nextVisit(stored, Date.now());
      const changed = !current.current || next.since !== current.current.since;
      current.current = next;
      if (changed) {
        setVisit(next);
      }
      await env.panelStore.set("visit", next).catch(() => undefined);
    })();
    return () => {
      active = false;
    };
  }, [env, present, now]);

  /** After stored mail was cleared: this counts as the first visit again. */
  const forget = useCallback(() => {
    current.current = { seenAt: Date.now() };
    loaded.current = true;
    setVisit(current.current);
  }, []);

  return { visit, forget };
}
