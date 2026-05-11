import { useEffect, useRef } from 'react';

/**
 * Fires native browser notifications when the league phase changes.
 *
 * Status flow:  null → setup → voting → active → completed
 *
 * Rules:
 *  - Skips the very first render (don't spam on page load).
 *  - Skips backward / same-status transitions.
 *  - If permission is 'default', silently requests it before showing.
 *  - If permission is 'denied', gives up quietly.
 */

const NOTIFICATIONS = {
  // previous → next
  'setup→voting': {
    title: '🗳️ Voting is open!',
    body: 'Head to the League page and vote for your match official.',
    tag: 'rl-voting-open',
  },
  'voting→active': {
    title: '✅ League is live!',
    body: 'The match official has been elected. Time to play!',
    tag: 'rl-league-active',
  },
  'null→active': {
    title: '✅ League is live!',
    body: 'The match official has been elected. Time to play!',
    tag: 'rl-league-active',
  },
  'active→completed': {
    title: '🏆 League complete!',
    body: 'The season is over. Check the results on the League page.',
    tag: 'rl-league-completed',
  },
};

async function requestAndNotify({ title, body, tag }) {
  if (!('Notification' in window)) return;

  let permission = Notification.permission;

  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') return;

  // Use service worker if available (shows even when tab is closed on mobile)
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    if (reg?.showNotification) {
      reg.showNotification(title, { body, tag, icon: '/favicon.svg' });
      return;
    }
  }

  // Fallback to plain Notification
  new Notification(title, { body, tag, icon: '/favicon.svg' });
}

export function useLeagueNotifications(league) {
  const prevStatusRef = useRef(undefined); // undefined = first render

  useEffect(() => {
    const status = league?.status ?? null;

    // Skip first render — we don't know yet if this is a new event
    if (prevStatusRef.current === undefined) {
      prevStatusRef.current = status;
      return;
    }

    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    if (prev === status) return;

    const key = `${prev}→${status}`;
    const spec = NOTIFICATIONS[key];
    if (spec) {
      requestAndNotify(spec);
    }
  }, [league?.status]);
}

/**
 * Utility: imperatively request notification permission.
 * Returns the resulting permission string.
 */
export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}
