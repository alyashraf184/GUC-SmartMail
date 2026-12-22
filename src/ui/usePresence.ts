import { useEffect, useState } from "react";

/** True while SmartMail is really on screen: its tab is in front and the sidebar isn't slid away. */
export function usePresence() {
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState === "visible");
  const [onScreen, setOnScreen] = useState(true);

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
    const observer = new IntersectionObserver((entries) => setOnScreen(entries.at(-1)?.isIntersecting ?? true));
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  return tabVisible && onScreen;
}
