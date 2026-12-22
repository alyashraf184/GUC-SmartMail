import fs from "node:fs";
import path from "node:path";

type Target = { name: string; build: "opera" | "chrome"; path: string };

const home = (folder: string | undefined, ...rest: string[]) => (folder ? path.join(folder, ...rest) : "");

/** Where Chrome is usually installed. */
const targets: Target[] = [
  { name: "Chrome", build: "chrome", path: home(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe") },
  { name: "Chrome", build: "chrome", path: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" },
  { name: "Chrome", build: "chrome", path: "/usr/bin/google-chrome" }
];

/**
 * Chrome only, on purpose. Opera GX runs the same extension, but starting it from a test also wakes its
 * updater and shows pop-ups on the desktop of whoever is using it.
 */
export function findBrowser(): Target {
  const found = targets.find((target) => target.path && fs.existsSync(target.path));
  if (!found) {
    throw new Error("The browser tests need Google Chrome, and it isn't installed on this computer.");
  }
  return found;
}
