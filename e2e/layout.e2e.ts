import { afterAll, beforeAll, expect, it } from "vitest";
import { click, clickButton, shows, startSession, type Session } from "./harness";

let session: Session;
beforeAll(async () => {
  session = await startSession();
});
afterAll(() => session.close());

/** Everything that sticks out of the card it belongs to. */
function findSpills() {
  const spills: string[] = [];
  document.querySelectorAll("main .brief-card, main .panel-card, main .card, main .view").forEach((card) => {
    const edge = card.getBoundingClientRect();
    const out = [...card.querySelectorAll("*")].find((node) => {
      const box = node.getBoundingClientRect();
      return box.width > 1 && (box.right > edge.right + 0.5 || box.left < edge.left - 8) && !node.closest(".sr-only");
    });
    if (out) {
      spills.push(`<${out.tagName.toLowerCase()} class="${out.getAttribute("class")}"> sticks out of .${card.className}`);
    }
  });
  return spills;
}

it("keeps everything inside its card, from the narrowest sidebar to the widest", async () => {
  // The same page as the sidebar, but in a tab of its own, where its width is easy to set.
  const { panel: docked } = await session.openMail();
  await shows(docked, "Mail checked just now");
  const page = await session.browser.newPage();
  await page.goto(docked.url().replace("?dock=1", ""));
  const panel = page.mainFrame();
  await shows(panel, "Worth a look");

  const found: string[] = [];
  const look = async (where: string) => {
    await panel.evaluate(() => {
      document.querySelectorAll("details").forEach((fold) => (fold.open = true));
      document.querySelector<HTMLElement>('.card-main[aria-expanded="false"]')?.click();
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    found.push(...(await panel.evaluate(findSpills)).map((spill) => `${where}: ${spill}`));
  };
  for (const width of [340, 420, 560, 760]) {
    await page.setViewport({ width, height: 900 });
    await click(panel, "#tab-today");
    await look(`${width}px, Today`);
    await click(panel, "#tab-ask");
    await clickButton(panel, "Was anything postponed or cancelled?");
    await look(`${width}px, Ask`);
    await clickButton(panel, "Clear them now");
    await clickButton(panel, "Settings");
    await look(`${width}px, Settings`);
    await clickButton(panel, "Back to SmartMail");
  }
  expect(found).toEqual([]);
});
