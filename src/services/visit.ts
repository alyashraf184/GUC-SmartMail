/** When the student last looked at SmartMail, so it can say what is new since then. */
export type Visit = {
  /** End of the visit before this one. Missing on the very first visit. */
  since?: number;
  /** The last moment SmartMail was on screen. */
  seenAt: number;
};

/** Being away for less than this (a page reload, another tab) is still the same visit. */
export const NEW_VISIT_AFTER_MS = 30 * 60_000;

export function nextVisit(visit: Visit | undefined, now: number): Visit {
  if (!visit) {
    return { seenAt: now };
  }
  return now - visit.seenAt > NEW_VISIT_AFTER_MS ? { since: visit.seenAt, seenAt: now } : { ...visit, seenAt: now };
}

export function isNewSince(item: { receivedAt: string }, visit: Visit | undefined) {
  return visit?.since !== undefined && Date.parse(item.receivedAt) > visit.since;
}
