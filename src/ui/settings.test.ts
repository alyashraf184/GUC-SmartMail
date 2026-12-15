import { describe, expect, it } from "vitest";
import type { UserProfile } from "../types";
import { defaultSettings, parseList, senderKey, senderPreference, withDefaults, withSenderPreference } from "./settings";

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

describe("sender preferences", () => {
  const sender = { sender: "GUC Events", senderAddress: "Events@guc.edu.eg" };

  it("moves a sender between VIP, muted and neither", () => {
    let profile = { courses: [], vipSenders: [], mutedSenders: [] } as UserProfile;
    profile = withSenderPreference(profile, sender, "muted");
    expect(profile.mutedSenders).toEqual(["events@guc.edu.eg"]);
    expect(senderPreference(profile, sender)).toEqual({ preference: "muted" });

    profile = withSenderPreference(profile, sender, "vip");
    expect(profile).toMatchObject({ vipSenders: ["events@guc.edu.eg"], mutedSenders: [] });

    profile = withSenderPreference(profile, sender, "none");
    expect(senderPreference(profile, sender)).toEqual({ preference: "none" });
  });

  it("reports broader Settings rules that match the sender", () => {
    const profile = { courses: [], vipSenders: [], mutedSenders: ["GUC Events"] };
    expect(senderPreference(profile, sender)).toEqual({ preference: "muted", viaRule: "guc events" });
  });

  it("falls back to the display name without an address", () => {
    expect(senderKey({ sender: " Dr. Mona " })).toBe("dr. mona");
  });
});
