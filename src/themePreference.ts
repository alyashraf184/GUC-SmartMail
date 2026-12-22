/** The light/dark choice, shared by the panel (the sidebar) and the GUC mail page beside it. */
export type Theme = "light" | "dark";

/**
 * Where the panel leaves the choice for the mail page. The panel's own localStorage belongs to the
 * extension, so a script inside GUC mail can't read it; extension storage is open to both.
 */
export const PAGE_THEME_KEY = "local:theme";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export const systemThemeQuery = () => globalThis.matchMedia?.("(prefers-color-scheme: light)");

export function systemTheme(): Theme {
  return systemThemeQuery()?.matches ? "light" : "dark";
}

/** The user's choice, or the system's when they never chose. */
export function resolveTheme(choice: unknown): Theme {
  return isTheme(choice) ? choice : systemTheme();
}
