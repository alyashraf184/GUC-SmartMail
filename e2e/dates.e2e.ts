import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createSampleMail } from "../src/dev/sampleMail";
import { FakeMail, testMail } from "./fakeMail";
import { backgroundOf, click, clickButton, panelOf, shows, startSession, until, type Session } from "./harness";

const soon = new Date(Date.now() + 10 * 36e5);
const soonTime = soon.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const lab = testMail("soon", "CSEN 704 Lab 9", `Dear students,\n\nSubmit Lab 9 by ${soon.getDate()}/${soon.getMonth() + 1} at ${soonTime}.\n\nDr. Mona`);

let session: Session;
let opened: Awaited<ReturnType<Session["openMail"]>>;
beforeAll(async () => {
  session = await startSession({ mail: new FakeMail([lab, ...createSampleMail()]), allow: { permissions: ["notifications"] } });
  opened = await session.openMail();
  await shows(opened.panel, "Worth a look");
});
afterAll(() => session.close());

const rows = () => opened.panel.$$eval(".when-row", (all) => all.length);

it("counts what is due soon on the toolbar button", async () => {
  const background = await backgroundOf(session.browser);
  expect(await until("a number on the button", () => background.evaluate(() => chrome.action.getBadgeText({})))).toMatch(/^\d+$/);
  await until("the alarm for the next reminder", () => background.evaluate(async () => Boolean(await chrome.alarms.get("smartmail-reminders"))));
});

it("removes a wrong date and brings it back", async () => {
  const before = await rows();
  expect(before).toBeGreaterThan(0);
  await click(opened.panel, '.when-row [aria-label^="Remove this date"]');
  await until("one date less", async () => (await rows()) === before - 1);
  await clickButton(opened.panel, "Undo");
  await until("the date to come back", async () => (await rows()) === before);
});

it("saves tasks and events as a calendar file", async () => {
  const downloads = path.join(session.folder, "downloads");
  fs.mkdirSync(downloads);
  const devtools = await session.browser.target().createCDPSession();
  await devtools.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await click(opened.panel, ".dates-tools .btn");
  const file = await until("the calendar file", async () => fs.readdirSync(downloads).find((name) => name.endsWith(".ics")));
  const calendar = fs.readFileSync(path.join(downloads, file!), "utf8");
  expect(calendar).toMatch(/^BEGIN:VCALENDAR/);
  expect(calendar).toContain("SUMMARY:Due: CSEN 704 Lab 9");
  expect(calendar).toContain("SUMMARY:DMET 502 final exam");
});

it("remembers a ticked task after a reload", async () => {
  const doneTask = () => opened.panel.$eval(".todo.is-done .todo-text", (node) => node.textContent);
  await click(opened.panel, ".tick");
  const ticked = await until("the tick", doneTask);
  await opened.page.reload({ waitUntil: "load" });
  opened.panel = await panelOf(opened.page);
  expect(await until("the tick after the reload", doneTask)).toBe(ticked);
});

it("sends a notification when a deadline gets close", async () => {
  const background = await backgroundOf(session.browser);
  // Caught before it reaches Windows: a real one would pop up on the desktop of whoever runs the tests.
  await background.evaluate(() => {
    const sent: string[] = [];
    const catchIt = async (id: string) => (sent.push(id), id);
    Object.assign(globalThis, { sent });
    Object.defineProperty(chrome.notifications, "create", { configurable: true, value: catchIt });
    if ((chrome.notifications.create as unknown) !== catchIt) {
      throw new Error("The real notifications are still on, so this test stops here.");
    }
  });
  // Reminders come three hours before a deadline, so this one is two seconds away.
  await background.evaluate(async () => {
    const due = new Date(Date.now() + 3 * 36e5 + 2000).toISOString();
    await chrome.storage.local.set({ reminders: { notify: true, reminders: [{ id: "t", title: "Test deadline", due, hasTime: true, kind: "deadline" }] } });
  });
  await until("the notification", () => background.evaluate(() => (globalThis as unknown as { sent: string[] }).sent.includes("t")), 15_000);
  expect(opened.errors).toEqual([]);
});
