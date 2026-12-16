import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

/** Kept in the panel page's own storage, so every open panel (and the dock) shares it. */
export const THEME_KEY = "smartmail:theme";

const systemQuery = () => window.matchMedia?.("(prefers-color-scheme: light)");

export function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return systemQuery()?.matches ? "light" : "dark";
}

/** The stored choice, or the system's when nothing is stored. */
export function currentTheme(): Theme {
  return storedTheme() ?? systemTheme();
}

/** Run before the first render so the panel never flashes the wrong grade. */
export function applyTheme(theme: Theme | null = storedTheme()) {
  if (theme) {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    const sync = () => {
      applyTheme();
      setTheme(currentTheme());
    };
    const media = systemQuery();
    media?.addEventListener("change", sync);
    // Another open panel flipped the switch.
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY) {
        sync();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      media?.removeEventListener("change", sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage blocked: the switch still works for this panel.
    }
    applyTheme(next);
    setTheme(next);
  }, []);

  return { theme, toggle };
}
