import { describe, expect, it } from "vitest";
import { splitSentences } from "./sentences";

const texts = (text: string) => splitSentences(text).map((sentence) => sentence.text);

describe("splitSentences", () => {
  it("keeps separate lines apart and remembers the line above", () => {
    expect(splitSentences("Office hours\nMonday 28 December 10 AM\nSubmission is on the CMS")).toEqual([
      { text: "Office hours" },
      { text: "Monday 28 December 10 AM", above: "Office hours" },
      { text: "Submission is on the CMS", above: "Monday 28 December 10 AM" }
    ]);
  });

  it("joins lines a mail program wrapped mid-sentence", () => {
    expect(texts("Please submit your lab report to the course page\nbefore Sunday.")).toEqual(["Please submit your lab report to the course page before Sunday."]);
    expect(texts("The final project report for this course must be uploaded by\nSunday 20 December.")).toEqual([
      "The final project report for this course must be uploaded by Sunday 20 December."
    ]);
    expect(texts("Deadline:\nSunday 20/12")).toEqual(["Deadline: Sunday 20/12"]);
  });

  it("does not split after titles, clock times or dates", () => {
    expect(texts("Send it to Dr. Mona by 11 p.m. on Sunday. Thanks!")).toEqual(["Send it to Dr. Mona by 11 p.m. on Sunday.", "Thanks!"]);
    expect(texts("Due 20.12.2026 at 11.59 pm. Good luck.")).toEqual(["Due 20.12.2026 at 11.59 pm.", "Good luck."]);
  });

  it("keeps list items apart", () => {
    expect(texts("Please note\n- Quiz 2 is on Sunday\n- the lab is closed")).toEqual(["Please note", "- Quiz 2 is on Sunday", "- the lab is closed"]);
  });
});
