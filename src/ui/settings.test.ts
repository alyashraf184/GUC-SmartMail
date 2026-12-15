import { describe, expect, it } from "vitest";
import { defaultSettings, parseList, withDefaults } from "./settings";

describe("withDefaults", () => {
  it("fills missing fields and rejects unknown scan limits", () => {
    const settings = withDefaults({ scanLimit: 7 as never, profile: { courses: ["CSEN 704"] } as never });
    expect(settings.scanLimit).toBe(defaultSettings.scanLimit);
    expect(settings.profile).toEqual({ courses: ["CSEN 704"], vipSenders: [], mutedSenders: [] });
    expect(settings.ai.provider).toBe("chrome");
  });

  it("handles nothing stored yet", () => {
    expect(withDefaults(null)).toEqual(defaultSettings);
  });
});

describe("parseList", () => {
  it("splits on commas and newlines, trims and dedupes", () => {
    expect(parseList(" CSEN 704, DMET 502\nCSEN 704 ,, ")).toEqual(["CSEN 704", "DMET 502"]);
  });
});
