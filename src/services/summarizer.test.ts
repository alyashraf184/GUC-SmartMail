import { describe, expect, it } from "vitest";
import { summarizeMail } from "./summarizer";

describe("summarizeMail", () => {
  it("prioritizes action and deadline sentences", () => {
    const summary = summarizeMail({
      id: "1",
      subject: "Project update",
      sender: "Course Staff",
      receivedAt: "2026-07-01T10:00:00Z",
      preview: "Please submit the report by Friday. The examples are available online."
    });

    expect(summary).toContain("Please submit the report by Friday.");
  });

  it("removes common mail interface noise", () => {
    const summary = summarizeMail({
      id: "2",
      subject: "Reminder",
      sender: "Student Affairs",
      receivedAt: "2026-07-01T10:00:00Z",
      preview: "Expanded Message Contents Reply all | Confirm your registration today."
    });

    expect(summary).not.toMatch(/Expanded Message Contents|Reply all/i);
    expect(summary).toContain("Confirm your registration today.");
  });

  it("does not return more than 165 characters", () => {
    const summary = summarizeMail({
      id: "3",
      subject: "Long announcement",
      sender: "Registrar",
      receivedAt: "2026-07-01T10:00:00Z",
      preview: "Please review and confirm this deliberately long announcement with additional details. ".repeat(6)
    });

    expect(summary.length).toBeLessThanOrEqual(165);
  });
});
