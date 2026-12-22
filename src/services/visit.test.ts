import { describe, expect, it } from "vitest";
import { isNewSince, nextVisit } from "./visit";

const now = Date.parse("2026-12-15T10:00:00.000Z");
const MINUTE = 60_000;

describe("nextVisit", () => {
  it("has nothing to compare with on the first visit", () => {
    const first = nextVisit(undefined, now);
    expect(first).toEqual({ seenAt: now });
    expect(isNewSince({ receivedAt: new Date(now).toISOString() }, first)).toBe(false);
  });

  it("keeps the same starting point through reloads, and moves it after a break", () => {
    const visit = { since: now - 600 * MINUTE, seenAt: now };
    expect(nextVisit(visit, now + 10 * MINUTE)).toEqual({ since: visit.since, seenAt: now + 10 * MINUTE });
    const later = nextVisit(visit, now + 40 * MINUTE);
    expect(later).toEqual({ since: now, seenAt: now + 40 * MINUTE });
    expect(isNewSince({ receivedAt: new Date(now + 5 * MINUTE).toISOString() }, later)).toBe(true);
    expect(isNewSince({ receivedAt: new Date(now - 5 * MINUTE).toISOString() }, later)).toBe(false);
  });
});
