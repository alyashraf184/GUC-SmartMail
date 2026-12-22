import { build } from "wxt";
import { findBrowser } from "./browser";

/** Runs once before the tests, so they never test an old build. */
export default async function buildExtension() {
  const browser = findBrowser();
  await build({ browser: browser.build, logger: quiet });
  console.log(`Testing in ${browser.name}`);
}

const ignore = () => undefined;
const quiet = { debug: ignore, log: ignore, info: ignore, success: ignore, warn: console.warn, error: console.error, fatal: console.error, level: 0 };
