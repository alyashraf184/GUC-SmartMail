import { describe, expect, it } from "vitest";
import { isDarkColor, parseRgb } from "./topBar";

const dark = (color: string) => isDarkColor(parseRgb(color)!);

describe("top bar colours", () => {
  it("reads computed colours", () => {
    expect(parseRgb("rgb(0, 114, 198)")).toEqual({ r: 0, g: 114, b: 198, alpha: 1 });
    expect(parseRgb("rgba(0, 0, 0, 0)")).toEqual({ r: 0, g: 0, b: 0, alpha: 0 });
    expect(parseRgb("transparent")).toBeNull();
  });

  it("tells a dark bar from a light one", () => {
    expect(dark("rgb(0, 0, 0)")).toBe(true);
    expect(dark("rgb(0, 114, 198)")).toBe(true);
    expect(dark("rgb(255, 255, 255)")).toBe(false);
    expect(dark("rgb(244, 244, 244)")).toBe(false);
  });
});
