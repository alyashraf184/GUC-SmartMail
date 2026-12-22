import { describe, expect, it } from "vitest";
import { isOtherMailbox, mailboxOf } from "./mailbox";

/** An id built the way Exchange builds them: no compression, GUID-based, 36 characters of GUID, then the item. */
function exchangeId(guid: string, item: string) {
  const bytes = [0, 3, 36, 0, ...Buffer.from(guid), 0, 70, 0, ...Buffer.from(item)];
  return Buffer.from(bytes).toString("base64");
}

const mine = "ef013138-6fae-47d4-a06b-558f996abf88";
const theirs = "0b1c9a52-6fae-47d4-a06b-558f996abf88";

describe("mailboxOf", () => {
  it("is the same for every email in a mailbox, and different for another mailbox", () => {
    expect(exchangeId(mine, "first")).toMatch(/^AAMkAGVmMDEzMTM4/);
    expect(mailboxOf(exchangeId(mine, "first message"))).toBe(mailboxOf(exchangeId(mine, "second message")));
    expect(mailboxOf(exchangeId(mine, "first message"))).not.toBe(mailboxOf(exchangeId(theirs, "first message")));
  });

  it("admits when an id says nothing", () => {
    expect(mailboxOf("sample-1")).toBeUndefined();
    expect(mailboxOf(undefined)).toBeUndefined();
  });
});

describe("isOtherMailbox", () => {
  const listed = [exchangeId(theirs, "new message")];

  it("compares mailboxes when it can", () => {
    expect(isOtherMailbox({ listed, savedMailbox: mailboxOf(exchangeId(mine, "old message")), savedCount: 5, sharedCount: 0 })).toBe(true);
    expect(isOtherMailbox({ listed, savedMailbox: mailboxOf(listed[0]), savedCount: 5, sharedCount: 0 })).toBe(false);
  });

  it("goes by shared mail otherwise, and never by an empty listing", () => {
    expect(isOtherMailbox({ listed: ["x"], savedCount: 5, sharedCount: 0 })).toBe(true);
    expect(isOtherMailbox({ listed: ["x"], savedCount: 5, sharedCount: 1 })).toBe(false);
    expect(isOtherMailbox({ listed: ["x"], savedCount: 0, sharedCount: 0 })).toBe(false);
    expect(isOtherMailbox({ listed: [], savedMailbox: "a", savedCount: 5, sharedCount: 0 })).toBe(false);
  });
});
