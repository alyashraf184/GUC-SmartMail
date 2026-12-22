import { describe, expect, it } from "vitest";
import type { MailMessage } from "../types";
import { createSampleMail } from "../dev/sampleMail";
import { analyzeMessages } from "./analyzer";
import { searchMail } from "./search";
import { groupThreads } from "./threads";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const conversations = groupThreads(analyzeMessages(createSampleMail(now), { now }));
const top = (question: string, count = 1) => searchMail(conversations, question, now).slice(0, count).map((item) => item.subject);

describe("searchMail", () => {
  it.each([
    ["When is the CSEN704 quiz?", "CSEN 704 Quiz 2 postponed"],
    ["what does 502 lab 5 need", "DMET 502 Lab 5 submission"],
    ["Can I hand in assignment 3 with three people?", "Re: CSEN 704 Assignment 3 released"],
    ["did hany publish the marks", "Midterm grades published"],
    ["internships?", "Summer internship program: applications open"],
    ["which room is german in", "German lecture moved to H14 tomorrow"]
  ])("%s", (question, subject) => {
    expect(top(question)).toEqual([subject]);
  });

  it("answers questions about time with dated mail", () => {
    for (const question of ["What's due this week?", "What do I have to hand in this week?"]) {
      const found = top(question, 5);
      expect(found).toContain("DMET 502 Lab 5 submission");
      expect(found).toContain("Re: CSEN 704 Assignment 3 released");
      expect(found.slice(0, 3)).not.toContain("MUN club recruitment fair this week");
    }
  });

  it("prefers the newer of two emails that fit equally well", () => {
    const quiz = (id: string, days: number): MailMessage => ({ id, subject: "Physics quiz", sender: "Dr. X", receivedAt: new Date(now - days * 24 * 36e5).toISOString(), preview: "", body: "The quiz covers two chapters." });
    const found = searchMail(groupThreads(analyzeMessages([quiz("old", 40), quiz("new", 3)], { now })), "physics quiz", now);
    expect(found.map((item) => item.id)).toEqual(["new", "old"]);
  });

  it("puts the email that fits the whole question first", () => {
    const from = (id: string, subject: string, body: string, days: number): MailMessage => ({ id, subject, sender: "Dr. X", receivedAt: new Date(now - days * 24 * 36e5).toISOString(), preview: "", body });
    const others = Array.from({ length: 30 }, (_, n) => from(`n${n}`, `Notice ${n}`, "Nothing special.", 5));
    const mail = [from("math", "Math final exam", "The final exam is in hall 1.", 1), from("thermo", "Halls", "The thermodynamics exam is in hall 9.", 20), ...others];
    const found = searchMail(groupThreads(analyzeMessages(mail, { now })), "Where is the thermodynamics exam?", now);
    expect(found.map((item) => item.id)).toEqual(["thermo", "math"]);
  });

  it("finds nothing for something that isn't there", () => {
    expect(top("parking permit")).toEqual([]);
    expect(top("what about it?")).toEqual([]);
  });
});
