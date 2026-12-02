import { today } from './dates';
import { reminders } from './ledger';
import type { AppData } from './types';

export const notificationsSupported = () => typeof Notification !== 'undefined';

export async function askNotificationPermission(): Promise<boolean> {
  if (!notificationsSupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

/**
 * Shows phone notifications for today's reminders that haven't been shown yet.
 * Runs whenever the app is opened or brought to the front.
 * Returns the keys shown, so they are not repeated.
 */
export async function fireDueNotifications(d: AppData): Promise<string[]> {
  if (!d.settings.notificationsOn || !notificationsSupported() || Notification.permission !== 'granted') return [];
  const on = today();
  const due = reminders(d.borrowers, d.payments, d.petty, on, 0).filter((r) => r.date === on && !d.settings.notified[r.key]);
  if (!due.length) return [];
  const reg = await navigator.serviceWorker?.getRegistration();
  for (const r of due) {
    const opts: NotificationOptions = { body: r.body, tag: r.key, icon: './icon-192.png', badge: './icon-192.png' };
    if (reg) await reg.showNotification(r.title, opts);
    else new Notification(r.title, opts);
  }
  return due.map((r) => r.key);
}
