import type { Reminder } from "./services/reminders";

/** What the panel hands to the background script: the dates to watch and whether to show notifications. */
export type ReminderPlan = { notify: boolean; reminders: Reminder[] };

export const REMINDERS_KEY = "local:reminders";
/** When the background script last looked, so no reminder is shown twice. */
export const REMINDERS_CHECKED_KEY = "local:remindersCheckedAt";
