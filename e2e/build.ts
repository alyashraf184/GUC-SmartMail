import { execFileSync } from "node:child_process";
import path from "node:path";
import { findBrowser } from "./browser";

/**
 * Runs once before the tests, so they never test an old build. It is a program of its own, exactly like
 * `npm run build`: built from inside the test tool, React would come out in its slower developer version.
 */
export default function buildExtension() {
  const { name, build } = findBrowser();
  const root = path.resolve(import.meta.dirname, "..");
  execFileSync(process.execPath, [path.join(root, "node_modules/wxt/bin/wxt.mjs"), "build", "-b", build], { cwd: root, env: { ...process.env, NODE_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] });
  console.log(`Testing in ${name}`);
}
