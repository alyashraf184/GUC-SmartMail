import { describe, expect, it } from "vitest";
import { DEFAULT_IGNORED_SENDERS, describeRule, ignoreReason, splitIgnored, withoutRule } from "./ignore";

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

  it("never hides coursework for a word with two meanings", () => {
    expect(ignoreReason(mail("Dr. Mona Hamdy", "COMM 602 Assignment 2", "Compute the bandwidth of each frequency band. Submit by 24/12."), rules)).toBeUndefined();
    expect(ignoreReason(mail("Course Staff", "Assignment 4", "Build a playlist class and a song database."), rules)).toBeUndefined();
    expect(ignoreReason(mail("Eng. Karim", "Project idea", "A piano app with drums"), rules)).toBeUndefined();
    expect(ignoreReason(mail("IT Helpdesk", "Wi-Fi", "Please use the 5 GHz band in the library."), rules)).toBeUndefined();
  });

  it("still hides band and song mail", () => {
    expect(ignoreReason(mail("Student Union", "Band auditions tomorrow"), rules)).toBe("about music");
    expect(ignoreReason(mail("Clubs", "Join us", "Our band plays your favourite songs on Thursday"), rules)).toBe("about music");
    expect(ignoreReason(mail("Dr. Ali", "Music Academy opening"), rules)).toBe("about music");
  });

  it("splits a list, and can take back the rule that hid an email", () => {
    const mails = [mail("SCAD"), mail("Dr. Mona Hamdy"), mail("Student Union", "Band auditions tomorrow")];
    const { shown, hidden } = splitIgnored(mails, rules);
    expect(shown.map((m) => m.sender)).toEqual(["Dr. Mona Hamdy"]);
    expect(hidden.map(({ rule }) => describeRule(rule))).toEqual(["from SCAD", "about music"]);
    const relaxed = hidden.reduce((current, { rule }) => withoutRule(current, rule), rules);
    expect(splitIgnored(mails, relaxed).hidden).toEqual([]);
  });
});
