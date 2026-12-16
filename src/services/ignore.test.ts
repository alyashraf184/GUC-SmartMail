import { describe, expect, it } from "vitest";
import { DEFAULT_IGNORED_SENDERS, ignoreReason, withoutIgnored } from "./ignore";

const rules = { ignoredSenders: DEFAULT_IGNORED_SENDERS, ignoreMusic: true };
const mail = (sender: string, subject = "Hello", body = "", senderAddress?: string) => ({ sender, senderAddress, subject, preview: body, body });

describe("ignoreReason", () => {
  it("hides the default senders however they are written", () => {
    expect(ignoreReason(mail("GUC English Center"), rules)).toBe("from English Center");
    expect(ignoreReason(mail("German Language Center", "x", "", "german.center@guc.edu.eg"), rules)).toBe("from German Center");
    expect(ignoreReason(mail("On Spot"), rules)).toBe("from OnSpot");
    expect(ignoreReason(mail("SCAD"), rules)).toBe("from SCAD");
    expect(ignoreReason(mail("GUC Library"), rules)).toBe("from GUC Library");
    expect(ignoreReason(mail("Travel Office"), rules)).toBe("from Travel Office");
  });

  it("hides music mail by whole words only", () => {
    expect(ignoreReason(mail("Student Union", "Spring concert tickets"), rules)).toBe("about music");
    expect(ignoreReason(mail("Clubs", "Auditions", "Join the GUC choir this week"), rules)).toBe("about music");
    expect(ignoreReason(mail("IT", "Network bandwidth upgrade"), rules)).toBeUndefined();
    expect(ignoreReason(mail("Dr. Mona Hamdy", "CSEN 704 Assignment 3 released"), rules)).toBeUndefined();
  });

  it("keeps music mail when the music rule is off", () => {
    expect(ignoreReason(mail("Clubs", "Concert"), { ...rules, ignoreMusic: false })).toBeUndefined();
  });

  it("filters a list", () => {
    expect(withoutIgnored([mail("SCAD"), mail("Dr. Mona Hamdy")], rules).map((m) => m.sender)).toEqual(["Dr. Mona Hamdy"]);
  });
});
