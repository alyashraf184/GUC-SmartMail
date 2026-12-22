// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPreviewEnv } from "../dev/previewEnv";
import type { MailMessage } from "../types";
import { App } from "./App";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const slow = { timeout: 8000 };

async function writeBrief() {
  await screen.findByText("Needs you", {}, slow);
  await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull(), slow);
  fireEvent.click(screen.getByRole("tab", { name: /Brief/ }));
  fireEvent.click(await screen.findByRole("button", { name: /Write my brief/ }));
  await screen.findByText("What matters", {}, slow);
}

const firstTick = () => within(screen.getByRole("region", { name: /To do/ })).getAllByRole("checkbox")[0]!;

describe("the panel", () => {
  beforeEach(() => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList);
  });

  it("never shows saved mail to the next person who signs in", async () => {
    const { env } = createPreviewEnv();
    const someoneElses: MailMessage = { id: "other-student-1", subject: "Private grade review", sender: "Dr. X", receivedAt: new Date().toISOString(), preview: "", body: "Secret" };
    await env.cache.putMany([someoneElses]);
    await env.panelStore.set("marks", { "task|other-student-1|x": { mark: "done", at: Date.now() } });

    render(<App env={env} />);
    const seen: boolean[] = [];
    const watcher = new MutationObserver(() => seen.push(document.body.textContent!.includes("Private grade review")));
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
    await screen.findByText("Needs you", {}, slow);
    watcher.disconnect();

    expect(seen).not.toContain(true);
    expect((await env.cache.getMany(["other-student-1"])).size).toBe(0);
    expect(await env.panelStore.get("marks")).toBeUndefined();
  }, 15_000);

  it("shows no saved mail when the session has expired", async () => {
    const { env, setScenario } = createPreviewEnv();
    await env.cache.putMany([{ id: "sample-csen704-a3", subject: "Saved subject", sender: "Dr. X", receivedAt: new Date().toISOString(), preview: "", body: "Saved" }]);
    setScenario("sessionExpired");
    render(<App env={env} />);
    await screen.findByText(/session expired/i, {}, slow);
    expect(document.body.textContent).not.toContain("Saved subject");
  }, 15_000);

  it("keeps the brief and ticked tasks across tabs and page reloads", async () => {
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
