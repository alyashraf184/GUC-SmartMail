import { describe, expect, it } from "vitest";
import { cleanSender, cleanSubject, isDraftMessage, normalizeMessageFields } from "./mailNormalization";

describe("mail normalization", () => {
  it("extracts sender and subject from combined OWA headers", () => {
    const message = normalizeMessageFields({ id: "1", sender: "From Dr. Ali, Subject Project Update To Students", subject: "Visible mail", receivedAt: "2026-07-01", preview: "Please review" });
    expect(message.sender).toBe("Dr. Ali");
    expect(message.subject).toBe("Project Update");
  });

  it("removes address and chrome text", () => {
    expect(cleanSender("From Dr. Ali <ali@guc.edu.eg>")).toBe("Dr. Ali");
    expect(cleanSubject("Subject Quiz To: Students")).toBe("Quiz");
  });

  it("recognizes draft markers in scanned fields", () => {
    expect(isDraftMessage({ id: "2", sender: "Me", subject: "[Draft] Reply", receivedAt: "2026-07-01", preview: "" })).toBe(true);
  });

  it("does not mistake a received message discussing drafts for a draft", () => {
    expect(isDraftMessage({ id: "3", sender: "Dr. Ali", subject: "Review the draft report", receivedAt: "2026-07-01", preview: "Please share feedback." })).toBe(false);
  });
});
