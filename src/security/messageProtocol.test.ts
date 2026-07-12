import { describe, expect, it } from "vitest";
import { clampScanLimit, trustedParentOrigin } from "./messageProtocol";

describe("message protocol", () => {
  it("accepts the GUC mailbox as a parent origin", () => {
    expect(trustedParentOrigin("https://mail.guc.edu.eg/owa/#path=/mail", "chrome-extension://smartmail")).toBe("https://mail.guc.edu.eg");
  });

  it("uses the GUC mailbox when packaged extension referrer data is unavailable", () => {
    expect(trustedParentOrigin("", "chrome-extension://smartmail")).toBe("https://mail.guc.edu.eg");
  });

  it("rejects an unexpected embedding origin", () => {
    expect(trustedParentOrigin("https://attacker.example/frame", "chrome-extension://smartmail")).toBeNull();
  });

  it("allows same-origin local preview embedding", () => {
    expect(trustedParentOrigin("http://127.0.0.1:3000/", "http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000");
  });

  it("clamps scan limits to the rendered-scan safety cap", () => {
    expect(clampScanLimit(0)).toBe(1);
    expect(clampScanLimit(5000)).toBe(100);
    expect(clampScanLimit("100")).toBe(25);
  });
});
