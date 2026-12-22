import { useCallback, useEffect, useRef, useState } from "react";
import { withMarks, type Mark, type Marks } from "../services/marks";
import type { PanelEnv } from "./env";

/** Ticks and dismissals, saved as they change so they survive tab switches and page reloads. */
export function useMarks(env: PanelEnv) {
  const [marks, setMarks] = useState<Marks>({});
  const current = useRef<Marks>({});

  useEffect(() => {
    let active = true;
    void env.panelStore.get("marks").then((stored) => {
      if (active && stored) {
        // Anything ticked before the stored marks arrived wins.
        current.current = { ...stored, ...current.current };
        setMarks(current.current);
      }
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [env]);

  const mark = useCallback(
    (changes: Record<string, Mark | null>) => {
      current.current = withMarks(current.current, changes, Date.now());
      setMarks(current.current);
      void env.panelStore.set("marks", current.current).catch(() => undefined);
    },
    [env]
  );

  /** After "Clear stored mail": the store is already empty, so only the copy on screen goes. */
  const forget = useCallback(() => {
    current.current = {};
    setMarks({});
  }, []);

  return { marks, mark, forget };
}
