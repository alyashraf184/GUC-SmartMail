// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDock } from "./dock";

afterEach(() => {
  document.documentElement.innerHTML = "<head></head><body></body>";
});

describe("createDock", () => {
  it("lets the panel use Chrome's built-in AI and the clipboard", () => {
    const dock = createDock({ panelUrl: "about:blank", saveOpen: vi.fn(), saveWidth: vi.fn() });
    expect(document.querySelector("iframe")).toBeNull();
    dock.open(false);
    const allow = document.querySelector("iframe")?.getAttribute("allow") ?? "";
    expect(allow).toContain("language-model");
    expect(allow).toContain("clipboard-write");
    dock.remove();
    expect(document.querySelector("iframe")).toBeNull();
  });
});
