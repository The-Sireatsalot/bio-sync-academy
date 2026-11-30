import { useSyncExternalStore } from "react";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getUtcDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Zero-based day number within the UTC calendar year. */
export function getUtcDayIndex(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Math.floor(
    (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / DAY_MS,
  );
}

let currentDate = getUtcDate();
let rolloverTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function scheduleNextRollover() {
  if (rolloverTimer !== undefined) clearTimeout(rolloverTimer);

  const now = new Date();
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  const delay = Math.max(1, nextUtcMidnight - now.getTime());

  rolloverTimer = setTimeout(() => {
    const nextDate = getUtcDate();
    if (nextDate !== currentDate) {
      currentDate = nextDate;
      listeners.forEach(listener => listener());
    }
    scheduleNextRollover();
  }, delay);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    currentDate = getUtcDate();
    scheduleNextRollover();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && rolloverTimer !== undefined) {
      clearTimeout(rolloverTimer);
      rolloverTimer = undefined;
    }
  };
}

export function useDashboardDate(): string {
  return useSyncExternalStore(subscribe, () => currentDate, getUtcDate);
}