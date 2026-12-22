import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type ElementHandle, type Frame, type HTTPRequest, type Page } from "puppeteer-core";
import { findBrowser } from "./browser";
import { FakeAi, OLLAMA_URL } from "./fakeAi";
import { FakeMail, MAIL_URL } from "./fakeMail";

const root = path.resolve(import.meta.dirname, "..");

export type Session = {
  browser: Browser;
  mail: FakeMail;
  ai: FakeAi;
  /** A scratch folder that is deleted at the end. */
  folder: string;
  openMail(): Promise<{ page: Page; panel: Frame; errors: string[] }>;
  close(): Promise<void>;
};

/**
 * Opens a real browser with SmartMail in it, on an empty throwaway profile: your own tabs, mail and
 * settings are never touched. Nothing can reach the internet, because every address is made unfindable
 * and the two SmartMail needs are answered by the fakes.
 *
 * `allow` adds permissions to a copy of the extension: a script can't click "Allow" in the browser's own prompt.
 */
export async function startSession({ mail = new FakeMail(), allow = {} }: { mail?: FakeMail; allow?: { permissions?: string[]; host_permissions?: string[] } } = {}): Promise<Session> {
  const target = findBrowser();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "smartmail-e2e-"));
  const extension = path.join(folder, "extension");
  fs.cpSync(path.join(root, ".output", `${target.build}-mv3`), extension, { recursive: true });
  const manifestFile = path.join(extension, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  manifest.permissions.push(...(allow.permissions ?? []));
  manifest.optional_permissions = manifest.optional_permissions.filter((name: string) => !allow.permissions?.includes(name));
  manifest.host_permissions.push(...(allow.host_permissions ?? []));
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));

  const browser = await puppeteer.launch({
    executablePath: target.path,
    headless: true,
    pipe: true,
    enableExtensions: [extension],
    userDataDir: path.join(folder, "profile"),
    defaultViewport: { width: 1500, height: 1000 },
    args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--no-first-run", "--window-size=1500,1000"]
  });
  const ai = new FakeAi();

  const route = (request: HTTPRequest) => {
    const url = request.url();
    if (url.startsWith(new URL(MAIL_URL).origin)) {
      void request.respond(mail.answer(request));
    } else if (url.startsWith(OLLAMA_URL)) {
      void request.respond(ai.answer(request));
    } else {
      void request.continue();
    }
  };

  return {
    browser,
    mail,
    ai,
    folder,
    async openMail() {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.setRequestInterception(true);
      page.on("request", route);
      await mail.signIn(page);
      await page.goto(MAIL_URL, { waitUntil: "load" });
      return { page, panel: await panelOf(page), errors };
    },
    async close() {
      await browser.close();
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  };
}

/** The SmartMail sidebar inside the mail page, once it has stopped sliding in: a click aimed while it moves would miss. */
export async function panelOf(page: Page): Promise<Frame> {
  const frame = await page.waitForFrame((candidate) => candidate.url().includes("panel.html"), { timeout: 10_000 });
  await frame.waitForSelector(".panel .bar", { timeout: 10_000 });
  await settled(page);
  return frame;
}

/** Waits until the sidebar is on screen and still. */
export async function settled(page: Page) {
  let last: number | undefined;
  await until("the sidebar to stop moving", async () => {
    const x = await page.evaluate(() => document.querySelector("iframe")!.getBoundingClientRect().x);
    const still = x === last && x < 1400;
    last = x;
    return still;
  });
}

export const text = (frame: Frame) => frame.evaluate(() => document.body.innerText);

/** Repeats `check` until it gives something truthy. The page changes on its own time, so tests wait for it instead of sleeping. */
export async function until<T>(what: string, check: () => Promise<T>, timeout = 10_000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    // A page that is still loading throws; that only means "not yet".
    const result = await check().catch(() => undefined);
    if (result) {
      return result;
    }
    if (Date.now() > end) {
      throw new Error(`Waited ${timeout / 1000} seconds for ${what}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export const shows = (frame: Frame, words: string) => until(`"${words}"`, async () => (await text(frame)).includes(words));

export async function click(frame: Frame, selector: string) {
  await press(await frame.waitForSelector(selector, { timeout: 8000 }));
}

/** Clicks a button by what it says, or by its label for screen readers when it is only an icon. */
export async function clickButton(frame: Frame, name: string) {
  const find = async () =>
    (await frame.evaluateHandle((wanted) => [...document.querySelectorAll("button")].find((button) => button.innerText.trim() === wanted || button.getAttribute("aria-label") === wanted) ?? null, name)).asElement() as ElementHandle<Element> | null;
  await press(await until(`the button "${name}"`, find));
}

async function press(element: ElementHandle<Element> | null) {
  await element!.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await element!.click();
}

/** SmartMail's background script, which has no page of its own. */
export async function backgroundOf(browser: Browser) {
  const target = await browser.waitForTarget((candidate) => candidate.type() === "service_worker" && candidate.url().endsWith("/background.js"), { timeout: 8000 });
  return (await target.worker())!;
}
