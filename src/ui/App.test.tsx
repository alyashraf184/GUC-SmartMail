// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPreviewEnv } from "../dev/previewEnv";
import type { MailMessage } from "../types";
import { App } from "./App";
import { withDefaults, type AiSettings } from "./settings";

const slow = { timeout: 8000 };

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const mail = (id: string, subject: string, extra: Partial<MailMessage> = {}): MailMessage => ({
  id,
  subject,
  sender: "Dr. X",
  receivedAt: new Date().toISOString(),
  preview: "",
  body: "Text",
  ...extra
});

/** Opens the panel on the sample mail and waits until the mail check is over. */
async function openPanel({ ai, ...options }: { ai?: Partial<AiSettings>; lastVisitHoursAgo?: number; pace?: number; mail?: MailMessage[] } = {}) {
  const preview = createPreviewEnv({ pace: 0.02, ...options });
  if (ai) {
    await preview.env.settings.save({ ...withDefaults(null), ai: { provider: "chrome", model: "", apiKeys: {}, ...ai } });
  }
  const page = render(<App env={preview.env} />);
  await screen.findByRole("heading", { name: /Worth a look/ }, slow);
  await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull(), slow);
  return { ...preview, page };
}

const region = (name: RegExp) => screen.getByRole("region", { name });
const ticks = () => within(region(/^To do/)).getAllByRole("checkbox");
const isTicked = (name: string) => screen.getByRole("checkbox", { name }).getAttribute("aria-checked");
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole("tab", { name }));

describe("Today", () => {
  it("writes the brief by itself with an on-device AI, and keeps it and the ticks across tabs and reloads", async () => {
    const { env, page } = await openPanel({ lastVisitHoursAgo: 10 });
    await screen.findByText(/Written by Sample AI/, {}, slow);
    expect(region(/Since you last looked/).textContent).toMatch(/2 new emails after/);

    // The AI's wording replaces SmartMail's own a moment after the brief lands.
    const name = (await screen.findByRole("checkbox", { name: /^You must submit your solution/ }, slow)).getAttribute("aria-label")!;
    fireEvent.click(screen.getByRole("checkbox", { name }));
    expect(isTicked(name)).toBe("true");
    openTab(/Ask/);
    openTab(/Today/);
    expect(isTicked(name)).toBe("true");

    // The same stores, a fresh page.
    page.unmount();
    render(<App env={env} />);
    await screen.findByText(/Written by Sample AI/, {}, slow);
    await waitFor(() => expect(isTicked(name)).toBe("true"), slow);
  }, 30_000);

  it("sends nothing to a cloud AI until it is asked to", async () => {
    const { env } = await openPanel({ ai: { provider: "groq", apiKeys: { groq: "gsk_test" } } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.queryByText(/Written by Sample AI/)).toBeNull();
    expect(await env.panelStore.get("brief")).toBeUndefined();
    // The page still says what matters, picked without AI.
    expect(region(/Your latest mail/).querySelectorAll(".point").length).toBeGreaterThan(2);

    fireEvent.click(screen.getByRole("button", { name: /Write my brief/ }));
    await screen.findByText(/Written by Sample AI/, {}, slow);
  }, 20_000);

  it("works without any AI", async () => {
    await openPanel({ ai: { provider: "off" } });
    expect(ticks().length).toBeGreaterThan(2);
    expect(screen.queryByRole("button", { name: /Write my brief/ })).toBeNull();
    expect(region(/^Changed/).textContent).toMatch(/Postponed CSEN 704 Quiz 2 postponed/);
  }, 15_000);

  it("shows an email from its source chip, even from a folded list", async () => {
    await openPanel({ ai: { provider: "off" } });
    const chip = within(region(/^Changed/)).getAllByRole("button", { name: /Show the email "CSEN 704 Quiz 2 postponed"/ })[0]!;
    fireEvent.click(chip);
    await waitFor(() => expect(document.querySelector(".card.is-open")?.textContent).toMatch(/The syllabus is unchanged/));
    expect(screen.getByText(/The syllabus is unchanged/).closest(".card")!.querySelector("button[aria-expanded='true']")).not.toBeNull();
  }, 15_000);

  it("narrows the page to one course", async () => {
    await openPanel({ ai: { provider: "off" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Show one course" })).getByRole("button", { name: /DMET 502/ }));
    expect(ticks().map((tick) => tick.getAttribute("aria-label"))).toEqual([expect.stringMatching(/Lab 5 should be uploaded/)]);
    fireEvent.click(screen.getByRole("button", { name: "Everything" }));
    expect(ticks().length).toBeGreaterThan(1);
  }, 15_000);

  it("says what the rules hide, and can show it again", async () => {
    await openPanel({ ai: { provider: "off" } });
    expect(screen.queryByText("Choir auditions on Thursday")).toBeNull();
    const fold = screen.getByText(/Hidden by your rules/).closest("details")!;
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    fireEvent.click(await within(fold).findByRole("button", { name: "Stop hiding music" }));
    await waitFor(() => expect(screen.queryByText(/Hidden by your rules/)).toBeNull());
  }, 15_000);

  it("can remove a task and bring it back", async () => {
    await openPanel({ ai: { provider: "off" } });
    const count = ticks().length;
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove "/ })[0]!);
    expect(ticks()).toHaveLength(count - 1);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(ticks()).toHaveLength(count);
  }, 15_000);
});

describe("Coming up", () => {
  const titles = () => [...region(/^Coming up/).querySelectorAll(".when-title")].map((title) => title.lastChild!.textContent);

  it("shows the quizzes and lectures the to-do list doesn't have", async () => {
    await openPanel({ ai: { provider: "off" } });
    expect(titles()).toContain("CSEN 704 Quiz 2 postponed");
    expect(titles()).not.toContain("DMET 502 Lab 5 submission");
    fireEvent.click(within(region(/^Coming up/)).getByRole("button", { name: /^Remove this date: .*Quiz 2 postponed/ }));
    expect(titles()).not.toContain("CSEN 704 Quiz 2 postponed");
    fireEvent.click(within(region(/^Coming up/)).getByRole("button", { name: "Undo" }));
    expect(titles()).toContain("CSEN 704 Quiz 2 postponed");
  }, 15_000);

  it("takes a wrong date off a task, and can put it back later", async () => {
    await openPanel({ ai: { provider: "off" } });
    const tasks = ticks().length;
    const withDate = /Lab 5 should be uploaded to the CMS before [\d/]+\s*Due/;
    expect(region(/^To do/).textContent).toMatch(withDate);
    fireEvent.click(within(region(/^To do/)).getByRole("button", { name: /Show the email "DMET 502 Lab 5/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Remove this date: [^,]*, end of day$/ }));
    expect(ticks()).toHaveLength(tasks);
    expect(region(/^To do/).textContent).not.toMatch(withDate);
    fireEvent.click(screen.getByRole("button", { name: /^Put back/ }));
    expect(region(/^To do/).textContent).toMatch(withDate);
  }, 15_000);

  it("saves every date as a calendar file", async () => {
    const files: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((file) => `blob:${files.push(file as Blob)}`);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await openPanel({ ai: { provider: "off" } });
    const button = screen.getByRole("button", { name: /^Add all \d+ dates to my calendar$/ });
    const count = Number(button.textContent!.match(/\d+/)![0]);
    expect(count).toBeGreaterThan(titles().length);
    fireEvent.click(button);
    expect(click).toHaveBeenCalledOnce();
    const text = await files[0]!.text();
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(count);
    expect(text).toMatch(/SUMMARY:Due: DMET 502 Lab 5 submission/);
    expect(text).toMatch(/SUMMARY:CSEN 704 Quiz 2 postponed/);
  }, 15_000);
});

describe("Ask", () => {
  const ask = async (question: string) => {
    fireEvent.change(screen.getByLabelText("Ask your mail"), { target: { value: question } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  };

  it("answers from the mail, shows the email behind it, and forgets on request", async () => {
    await openPanel();
    openTab(/Ask/);
    await waitFor(() => expect(document.body.textContent).toMatch(/Answered on this computer/));
    await ask("When is CSEN 704 quiz 2?");
    const answer = await screen.findByText(/Quiz 2 has been postponed to/, { selector: ".answer-text" }, slow);
    expect(within(answer.closest("li")!).getByText("CSEN 704 Quiz 2 postponed")).toBeTruthy();
    openTab(/Today/);
    openTab(/Ask/);
    expect(document.querySelectorAll(".answer")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear them now" }));
    expect(document.querySelectorAll(".answer")).toHaveLength(0);
  }, 15_000);

  it("finds matching emails without AI, and says when a cloud AI gets them", async () => {
    await openPanel({ ai: { provider: "off" } });
    openTab(/Ask/);
    await ask("lab 5");
    expect(await screen.findByText("These emails match:")).toBeTruthy();
    expect(screen.getByText("DMET 502 Lab 5 submission")).toBeTruthy();
    await ask("parking permit");
    expect(await screen.findByText(/No email matches/)).toBeTruthy();
    cleanup();
    await openPanel({ ai: { provider: "groq", apiKeys: { groq: "gsk_test" } } });
    openTab(/Ask/);
    expect(await screen.findByText(/8 at most\) are sent to Groq/)).toBeTruthy();
  }, 15_000);
});

describe("Ask in older mail", () => {
  const DAY = 24 * 36e5;
  const old = (days: number) => ({ receivedAt: new Date(Date.now() - days * DAY).toISOString() });
  const inbox = (count: number) => Array.from({ length: count }, (_, n) => mail(`mail-${n}`, `Notice ${n}`, { ...old(n / 5), isRead: false, body: n === 140 ? "The thermodynamics exam is in hall 9." : "Hello" }));

  it("reads the last 150 emails, while Today keeps to the newest 50", async () => {
    await openPanel({ ai: { provider: "off" }, mail: inbox(200) });
    const onToday = () => document.querySelector("#look-title .count")!.textContent;
    const before = onToday();
    openTab(/Ask/);
    // Asked right away: the answer waits for the older mail.
    fireEvent.change(screen.getByLabelText("Ask your mail"), { target: { value: "thermodynamics" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Reading your mail first...")).toBeTruthy();
    expect(await screen.findByText("Notice 140", {}, slow)).toBeTruthy();
    expect(screen.getByText(/^Searches your newest 150 emails, back to/)).toBeTruthy();
    openTab(/Today/);
    expect(onToday()).toBe(before);
  }, 15_000);

  it("can be stopped while it waits for the mail", async () => {
    await openPanel({ ai: { provider: "off" }, mail: inbox(200), pace: 0.1 });
    openTab(/Ask/);
    fireEvent.change(screen.getByLabelText("Ask your mail"), { target: { value: "thermodynamics" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Stopped.")).toBeTruthy();
    expect(screen.queryByText("Notice 140")).toBeNull();
  }, 15_000);
});

describe("reply drafts", () => {
  it("writes a draft to edit and copy", async () => {
    const copied = vi.fn(async () => undefined);
    vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText: copied } as unknown as Clipboard);
    await openPanel();
    const card = (await screen.findAllByText("Action required: advising form missing signature")).map((node) => node.closest(".card")!).find(Boolean)!;
    fireEvent.click(card.querySelector(".card-main")!);
    fireEvent.click(await within(card as HTMLElement).findByRole("button", { name: "Draft a reply" }));
    fireEvent.change(screen.getByLabelText("What do you want to say?"), { target: { value: "I will bring it on Sunday." } });
    fireEvent.click(screen.getByRole("button", { name: "Write a draft" }));
    const draft = (await screen.findByLabelText("Draft", { selector: "textarea" })) as HTMLTextAreaElement;
    expect(draft.value).toMatch(/^Dear Student Affairs,[\s\S]*bring it on Sunday/);
    fireEvent.change(draft, { target: { value: "My own words" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(copied).toHaveBeenCalledWith("My own words");
  }, 15_000);

  it("isn't offered without AI", async () => {
    await openPanel({ ai: { provider: "off" } });
    fireEvent.click(document.querySelector(".card-main")!);
    expect(screen.queryByRole("button", { name: "Draft a reply" })).toBeNull();
  }, 15_000);
});

describe("reminders", () => {
  it("hands the background script only what is still open, and nothing after clearing", async () => {
    const { savedPlan } = await openPanel({ ai: { provider: "off" } });
    await waitFor(() => expect(savedPlan.current?.reminders.length).toBeGreaterThan(2));
    expect(savedPlan.current!.notify).toBe(false);
    const titles = () => savedPlan.current!.reminders.map((reminder) => reminder.title);
    expect(titles()).toContain("DMET 502 Lab 5 submission");
    fireEvent.click(screen.getByRole("checkbox", { name: /Lab 5 should be uploaded/ }));
    await waitFor(() => expect(titles()).not.toContain("DMET 502 Lab 5 submission"));

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Remind me a day/ }));
    await waitFor(() => expect(savedPlan.current!.notify).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: /Clear stored mail/ }));
    await waitFor(() => expect(savedPlan.current).toEqual({ notify: false, reminders: [] }));
  }, 15_000);
});

describe("opening the sidebar", () => {
  it("checks for new mail every time, but not twice for one opening", async () => {
    let slide: (visible: boolean) => void = () => undefined;
    class FakeObserver {
      constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
        slide = (visible) => act(() => callback([{ isIntersecting: visible }]));
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    try {
      const { env } = createPreviewEnv({ pace: 0.02 });
      const createSource = vi.spyOn(env, "createSource");
      render(<App env={env} />);
      await screen.findByRole("heading", { name: /Worth a look/ }, slow);
      await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull(), slow);
      const first = createSource.mock.calls.length;

      // Sliding in for the first time, moments after the check that came with it.
      slide(false);
      slide(true);
      expect(createSource).toHaveBeenCalledTimes(first);

      const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10_000);
      slide(false);
      expect(createSource).toHaveBeenCalledTimes(first);
      slide(true);
      await waitFor(() => expect(createSource).toHaveBeenCalledTimes(first + 1));
      clock.mockRestore();
    } finally {
      vi.unstubAllGlobals();
    }
  }, 15_000);
});

describe("saved mail", () => {
  it("is never shown to the next person who signs in", async () => {
    const { env } = createPreviewEnv({ pace: 0.1 });
    await env.cache.putMany([mail("other-student-1", "Private grade review")]);
    await env.panelStore.set("marks", { "task|other-student-1|x": { mark: "done", at: Date.now() } });

    render(<App env={env} />);
    const seen: boolean[] = [];
    const watcher = new MutationObserver(() => seen.push(document.body.textContent!.includes("Private grade review")));
    watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
    await screen.findByRole("heading", { name: /Worth a look/ }, slow);
    watcher.disconnect();

    expect(seen).not.toContain(true);
    expect((await env.cache.getMany(["other-student-1"])).size).toBe(0);
    expect(await env.panelStore.get("marks")).toBeUndefined();
  }, 15_000);

  it("stays out of sight when the session has expired", async () => {
    const { env, setScenario } = createPreviewEnv({ pace: 0.02 });
    await env.cache.putMany([mail("sample-csen704-a3", "Saved subject")]);
    setScenario("sessionExpired");
    render(<App env={env} />);
    await screen.findByText(/session expired/i, {}, slow);
    expect(document.body.textContent).not.toContain("Saved subject");
  }, 15_000);
});
