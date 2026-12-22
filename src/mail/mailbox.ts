/**
 * Tells one mailbox from another by an Exchange item id, so mail saved for one person is never shown
 * to the next person who signs in on the same browser.
 *
 * Exchange ids are base64 and start with a type byte, a length and the mailbox's own GUID
 * (documented in MS-OXWSITEMID), so every email in a mailbox shares the same first characters.
 */
const EXCHANGE_ID = /^A[AQ]Mk[A-Za-z0-9+/_-]{52,}/;
/** 4 characters of header plus nearly all of the 36-character GUID. */
const MAILBOX_CHARS = 52;

export function mailboxOf(itemId: string | undefined): string | undefined {
  return itemId && EXCHANGE_ID.test(itemId) ? itemId.slice(0, MAILBOX_CHARS) : undefined;
}

/**
 * True when the listed mail belongs to someone other than the owner of the saved mail. When the ids
 * don't reveal the mailbox, saved mail that shares nothing with the listing counts as someone else's.
 */
export function isOtherMailbox({ listed, savedMailbox, savedCount, sharedCount }: { listed: string[]; savedMailbox?: string; savedCount: number; sharedCount: number }) {
  if (listed.length === 0) {
    return false;
  }
  const mailbox = mailboxOf(listed[0]);
  if (mailbox && savedMailbox) {
    return mailbox !== savedMailbox;
  }
  return savedCount > 0 && sharedCount === 0;
}
