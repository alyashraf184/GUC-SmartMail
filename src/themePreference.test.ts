import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveTheme } from "./themePreference";

const systemIs = (theme: "light" | "dark") => vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes(theme) }));

afterEach(() => vi.unstubAllGlobals());

describe("resolveTheme", () => {
  it("keeps the user's choice whatever the system uses", () => {
    systemIs("light");
    expect(resolveTheme("dark")).toBe("dark");
    systemIs("dark");
    expect(resolveTheme("light")).toBe("light");
  });

  it("follows the system when nothing valid is stored", () => {
    systemIs("light");
    expect(resolveTheme(null)).toBe("light");
    expect(resolveTheme("purple")).toBe("light");
    systemIs("dark");
    expect(resolveTheme(null)).toBe("dark");
  });
});
