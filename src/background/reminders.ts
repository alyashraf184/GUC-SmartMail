import { browser } from "wxt/browser";
import { storage } from "wxt/utils/storage";
import { REMINDERS_CHECKED_KEY, REMINDERS_KEY, type ReminderPlan } from "../reminderStore";
import { countSoon, dueReminders, nextChange, type Reminder } from "../services/reminders";
import { formatDue } from "../ui/format";

const ALARM = "smartmail-reminders";
/** More than this at once would bury the screen; the rest are counted in one line. */
const MAX_NOTIFICATIONS = 3;

/**
 * The number on the toolbar button, and reminders for those who asked for them. It works from the
 * dates the panel saved and an alarm for the next one: it never contacts GUC mail or any server.
 */
export function watchReminders(openMail: () => void) {
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) {
      void update();
    }
  });
  storage.watch<ReminderPlan>(REMINDERS_KEY, () => void update());
  browser.runtime.onStartup.addListener(() => void update());
  browser.runtime.onInstalled.addListener(() => void update());

  // The notifications API only exists once the student allowed it.
  const listen = () => {
    if (browser.notifications && !browser.notifications.onClicked.hasListener(onClick)) {
      browser.notifications.onClicked.addListener(onClick);
    }
  };
  const onClick = (id: string) => {
    void browser.notifications.clear(id);
    openMail();
  };
  listen();
  browser.permissions.onAdded.addListener(listen);
}

// One update at a time: two at once would both see the same reminder as new.
let running = Promise.resolve();
function update() {
  running = running.then(check, check);
  return running;
}

async function check() {
  const now = Date.now();
  const [plan, checkedAt] = await Promise.all([storage.getItem<ReminderPlan>(REMINDERS_KEY), storage.getItem<number>(REMINDERS_CHECKED_KEY)]);
  const reminders = plan?.reminders ?? [];

  const soon = countSoon(reminders, now);
  await browser.action.setBadgeBackgroundColor({ color: "#dc2626" });
  await browser.action.setBadgeText({ text: soon > 0 ? String(soon) : "" });
  await browser.action.setTitle({ title: soon > 0 ? `SmartMail: ${soon} due in the next 24 hours` : "Show or hide SmartMail" });

  await storage.setItem(REMINDERS_CHECKED_KEY, now);
  if (plan?.notify) {
    // Right after turning reminders on there is no last check; only what comes from now on counts.
    await notify(dueReminders(reminders, checkedAt ?? now, now));
  }

  const next = nextChange(reminders, now);
  if (next) {
    await browser.alarms.create(ALARM, { when: next + 1000 });
  } else {
    await browser.alarms.clear(ALARM);
  }
}

async function notify(due: Reminder[]) {
  if (due.length === 0 || !browser.notifications || !(await browser.permissions.contains({ permissions: ["notifications"] }))) {
    return;
  }
  const iconUrl = browser.runtime.getURL("/icon/128.png" as never);
  const shown = due.slice(0, MAX_NOTIFICATIONS);
  await Promise.all(
    shown.map((reminder) =>
      browser.notifications.create(reminder.id, {
        type: "basic",
        iconUrl,
        title: reminder.title,
        message: `${reminder.kind === "deadline" ? "Due" : "Starts"} ${formatDue(reminder)}`
      })
    )
  );
  if (due.length > shown.length) {
    await browser.notifications.create("more", { type: "basic", iconUrl, title: "SmartMail", message: `And ${due.length - shown.length} more dates coming up.` });
  }
}
