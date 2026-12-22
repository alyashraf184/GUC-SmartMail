import { describe, expect, it } from "vitest";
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
    const found = top("What's due this week?", 4);
    expect(found).toContain("DMET 502 Lab 5 submission");
    expect(found).not.toContain("Your password expires soon");
  });

  it("finds nothing for something that isn't there", () => {
    expect(top("parking permit")).toEqual([]);
    expect(top("what about it?")).toEqual([]);
  });
});
