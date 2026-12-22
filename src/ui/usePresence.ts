import { useEffect, useRef, useState } from "react";

export type Presence = {
  /** SmartMail is really on screen: its tab is in front and the sidebar isn't slid away. */
  present: boolean;
  /** How many times the sidebar slid back into view since the page loaded. */
  openings: number;
};

export function usePresence(): Presence {
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState === "visible");
  const [onScreen, setOnScreen] = useState(true);
  const [openings, setOpenings] = useState(0);
  const wasOnScreen = useRef(true);

  useEffect(() => {
    const update = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // The dock slides the frame out of the window; from in here only an observer can tell.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      const isOnScreen = entries.at(-1)?.isIntersecting ?? true;
      if (isOnScreen && !wasOnScreen.current) {
        setOpenings((count) => count + 1);
      }
      wasOnScreen.current = isOnScreen;
      setOnScreen(isOnScreen);
    });
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  return { present: tabVisible && onScreen, openings };
}
