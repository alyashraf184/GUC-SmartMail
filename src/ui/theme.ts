import { useCallback, useEffect, useState } from "react";
import { isTheme, resolveTheme, systemThemeQuery, type Theme } from "../themePreference";

/** Kept in the panel page's own storage, so every open panel (and the dock) shares it. */
export const THEME_KEY = "smartmail:theme";

export function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

/** The stored choice, or the system's when nothing is stored. */
export function currentTheme(): Theme {
  return resolveTheme(storedTheme());
}

/** Run before the first render so the panel never flashes the wrong grade. */
export function applyTheme(theme: Theme | null = storedTheme()) {
  if (theme) {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
}

/** `saveTheme` passes the choice on to the GUC mail page, so the page and the panel always match. */
export function useTheme(saveTheme: (choice: Theme | null) => Promise<void>) {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    const sync = () => {
      applyTheme();
      setTheme(currentTheme());
    };
    const media = systemThemeQuery();
    media?.addEventListener("change", sync);
    // Another open panel flipped the switch.
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY) {
        sync();
      }
    };
    window.addEventListener("storage", onStorage);
    // Covers a choice made before the mail page had a dark mode.
    void saveTheme(storedTheme());
    return () => {
      media?.removeEventListener("change", sync);
      window.removeEventListener("storage", onStorage);
    };
  }, [saveTheme]);

  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage blocked: the switch still works for this panel.
    }
    applyTheme(next);
    setTheme(next);
    void saveTheme(next);
  }, [saveTheme]);

  return { theme, toggle };
}
