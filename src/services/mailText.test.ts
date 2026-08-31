import { describe, expect, it } from "vitest";
import { cleanMailText } from "./mailText";

describe("cleanMailText", () => {
  it("removes OWA controls while retaining message content", () => {
    expect(cleanMailText("Expanded Message Contents Reply all | Please submit today. Do not reply")).toBe("Please submit today.");
  });

  it("removes invisible characters and additional reading-pane controls", () => {
    expect(cleanMailText("\u200bForward | More actions | Confirm your attendance.")).toBe("Confirm your attendance.");
  });
});
