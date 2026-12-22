// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPreviewEnv } from "../dev/previewEnv";
import { App } from "./App";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const slow = { timeout: 8000 };

async function writeBrief() {
  fireEvent.click(await screen.findByRole("button", { name: "Scan inbox" }));
  await screen.findByText("Needs you", {}, slow);
  await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull(), slow);
  fireEvent.click(screen.getByRole("tab", { name: /Brief/ }));
  fireEvent.click(await screen.findByRole("button", { name: /Write my brief/ }));
  await screen.findByText("What matters", {}, slow);
}

const firstTick = () => within(screen.getByRole("region", { name: /To do/ })).getAllByRole("checkbox")[0]!;

describe("the panel", () => {
  it("keeps the brief and ticked tasks across tabs and page reloads", async () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList);
    const { env } = createPreviewEnv();
    const page = render(<App env={env} />);
    await writeBrief();
    fireEvent.click(firstTick());
    expect(firstTick().getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: /Deadlines/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Brief/ }));
    expect(firstTick().getAttribute("aria-checked")).toBe("true");

    // The same stores, a fresh page.
    page.unmount();
    render(<App env={env} />);
    await screen.findByText("Needs you", {}, slow);
    fireEvent.click(screen.getByRole("tab", { name: /Brief/ }));
    await screen.findByText("What matters", {}, slow);
    await waitFor(() => expect(firstTick().getAttribute("aria-checked")).toBe("true"));
  }, 30_000);
});
