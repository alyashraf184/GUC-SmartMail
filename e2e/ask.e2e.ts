import { afterAll, beforeAll, expect, it } from "vitest";
import { createSampleMail } from "../src/dev/sampleMail";
import { FakeMail, testMail } from "./fakeMail";
import { backgroundOf, click, clickButton, panelOf, shows, startSession, text, until, type Session } from "./harness";

// 200 emails. The one about thermodynamics is number 140: too old for Today, but not for Ask.
const older = Array.from({ length: 185 }, (_, index) => testMail(`old-${index}`, `Notice ${index}`, index === 124 ? "The thermodynamics exam is in hall 9." : "Nothing special.", { hoursAgo: 24 * 10 + index, isRead: true }));

let session: Session;
let opened: Awaited<ReturnType<Session["openMail"]>>;
beforeAll(async () => {
  session = await startSession({ mail: new FakeMail([...createSampleMail(), ...older]), allow: { host_permissions: ["http://localhost:11434/*"] } });
  opened = await session.openMail();
});
afterAll(() => session.close());

// One story in order: each step starts where the one before it stopped.
it("sends nothing to an AI before one is chosen", async () => {
  const { panel } = opened;
  await shows(panel, "Worth a look");
  await shows(panel, "برجاء تسليم استمارة");
  await shows(panel, "Mail checked just now");
  expect(session.ai.asked).toEqual([]);
});

it("connects to the AI chosen in Settings, which then writes the brief", async () => {
  const { page, panel } = opened;
  let dialogs = 0;
  page.on("dialog", (dialog) => {
    dialogs += 1;
    void dialog.dismiss();
  });
  await clickButton(panel, "Settings");
  await panel.select('[aria-labelledby="set-ai"] select', "ollama");
  await clickButton(panel, "Test");
  await shows(panel, 'replied "OK"');
  await clickButton(panel, "Save provider");
  await shows(panel, "Saved.");
  await clickButton(panel, "Back to SmartMail");
  await shows(panel, "Fake overview");
  // What the AI writes is shown as text. Code inside it must never run.
  expect(await panel.$(".points img")).toBeNull();
  expect(dialogs).toBe(0);
});

it("answers from the last 150 emails, but sends the AI only the ones that match", async () => {
  const { panel } = opened;
  await click(panel, "#tab-ask");
  await panel.type(".ask-row input", "Where is the thermodynamics exam?");
  await click(panel, ".ask-send");
  await shows(panel, "Fake answer");
  const { prompt } = session.ai.asked.findLast((request) => request.kind === "ask")!;
  expect(prompt).toContain("thermodynamics exam is in hall 9");
  expect(prompt.match(/<email n=/g)!.length).toBeLessThanOrEqual(8);
  expect(await text(panel)).toMatch(/Searches your newest 150 emails, back to/);
  expect(await panel.$eval(".answer .card-subject", (node) => node.textContent)).toContain("Notice 124");
});

it("drafts a reply that can be copied, and sends no mail", async () => {
  const { panel } = opened;
  await click(panel, ".answer .card-main");
  await click(panel, ".reply-open");
  await panel.type(".reply textarea", "I will be there");
  await clickButton(panel, "Write a draft");
  await until("the draft", () => panel.evaluate(() => [...document.querySelectorAll<HTMLTextAreaElement>(".reply textarea")].some((area) => area.value.includes("Fake draft"))));
  await clickButton(panel, "Copy");
  await shows(panel, "Copied");
  expect(new Set(session.mail.calls)).toEqual(new Set(["FindItem", "GetItem"]));
});

it("keeps the brief after a reload without asking the AI again", async () => {
  const { page } = opened;
  const before = session.ai.count("digest");
  await page.reload({ waitUntil: "load" });
  const panel = await panelOf(page);
  await shows(panel, "Fake overview");
  await shows(panel, "Mail checked just now");
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(session.ai.count("digest")).toBe(before);
});

it("leaves no mail behind after Clear stored mail", async () => {
  const panel = await panelOf(opened.page);
  await clickButton(panel, "Settings");
  await clickButton(panel, "Clear stored mail");
  await shows(panel, "are gone from this browser");
  const background = await backgroundOf(session.browser);
  const settings = await background.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
  expect(settings).not.toMatch(/Quiz|Assignment|Notice|Fake|استمارة/);
  const rows = await panel.evaluate(async () => {
    const counts: Record<string, number> = {};
    const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((request.onsuccess = () => resolve(request.result)), (request.onerror = () => reject(request.error))));
    for (const { name } of await indexedDB.databases()) {
      const database = await done(indexedDB.open(name!));
      for (const store of database.objectStoreNames) {
        counts[`${name}/${store}`] = await done(database.transaction(store).objectStore(store).count());
      }
      database.close();
    }
    return counts;
  });
  expect(Object.keys(rows).length).toBeGreaterThan(0);
  expect(Object.values(rows).every((count) => count === 0), JSON.stringify(rows)).toBe(true);
  expect(opened.errors).toEqual([]);
});
