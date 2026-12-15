import { describe, expect, it } from "vitest";
import { stripQuotedReply } from "./quotedText";

describe("stripQuotedReply", () => {
  it("drops an Outlook-style quoted reply", () => {
    const body = [
      "Thanks, the lab is moved to Thursday.",
      "",
      "________________________________",
      "From: Student",
      "Sent: Monday, December 14, 2026 9:00 AM",
      "Subject: Lab time",
      "Can we move the lab?"
    ].join("\n");

    expect(stripQuotedReply(body)).toBe("Thanks, the lab is moved to Thursday.");
  });

  it("drops an 'On ... wrote:' quote", () => {
    const body = "Please submit by Friday 11:59 PM.\n\nOn Mon, Dec 14, 2026 at 9:00 AM Dr. Ali wrote:\n> old text";
    expect(stripQuotedReply(body)).toBe("Please submit by Friday 11:59 PM.");
  });

  it("keeps a forward that has no comment of its own", () => {
    const body = "-----Original Message-----\nFrom: Registrar\nSent: Monday\nRegistration closes Thursday.";
    expect(stripQuotedReply(body)).toBe(body);
  });

  it("leaves ordinary bodies untouched", () => {
    expect(stripQuotedReply("Quiz 2 is postponed to Sunday.")).toBe("Quiz 2 is postponed to Sunday.");
  });
});
