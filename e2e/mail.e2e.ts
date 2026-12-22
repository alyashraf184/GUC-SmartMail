import { afterEach, beforeEach, expect, it } from "vitest";
import { students, testMail } from "./fakeMail";
import { clickButton, panelOf, settled, shows, startSession, text, until, type Session } from "./harness";

let session: Session;
beforeEach(async () => {
  session = await startSession();
});
afterEach(() => session.close());

it("reads mail by itself, and again every time the sidebar opens", async () => {
  const { mail } = session;
  const { page, panel, errors } = await session.openMail();
  await shows(panel, "CSEN 704 Assignment 3 released");
  await shows(panel, "Mail checked just now");
  // Opening counts once, even though the sidebar also slides in.
  expect(mail.listings).toBe(1);

  mail.mail = [testMail("fresh", "Room change for the final exam", "The final exam moves to hall 7."), ...mail.mail];
  await new Promise((resolve) => setTimeout(resolve, 3200));
  await clickButton(panel, "Hide SmartMail");
  await until("the sidebar to slide away", () => page.evaluate(() => document.querySelector("iframe")!.getBoundingClientRect().x >= innerWidth));
  expect(mail.listings).toBe(1);

  await (await page.waitForSelector("button[title^='Open SmartMail']"))!.click();
  await settled(page);
  await shows(panel, "Room change for the final exam");
  expect(mail.listings).toBe(2);
  expect(errors).toEqual([]);
});

it("never shows one student's mail to the next", async () => {
  const { mail } = session;
  const { page, panel } = await session.openMail();
  await shows(panel, "CSEN 704 Assignment 3 released");

  mail.student = students.second;
  mail.mail = [testMail("second", "Second student's mail", "Hi")];
  await page.reload({ waitUntil: "load" });
  const next = await panelOf(page);
  let leaked = false;
  await until("the second student's mail", async () => {
    const shown = await text(next);
    leaked ||= shown.includes("Assignment 3 released");
    return shown.includes("Second student's mail");
  });
  expect(leaked).toBe(false);
});
