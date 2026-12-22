import { defineConfig } from "vitest/config";

/** `npm run test:e2e`: the built extension in a real browser. Slower than `npm test`, so it is a command of its own. */
export default defineConfig({
  test: {
    include: ["e2e/*.e2e.ts"],
    globalSetup: "e2e/build.ts",
    testTimeout: 40_000,
    hookTimeout: 40_000,
    // Every file opens its own browser; more than two at once would slow the computer down.
    maxWorkers: 2
  }
});
