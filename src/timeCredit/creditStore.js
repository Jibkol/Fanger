// Chat Time Credit — shared balance store (official).
// One balance per browser profile, persisted locally. Hours never become days.
// The clock runs only while a chat session is active; navigation never resets it.
// No server calls, no production DB involvement.
import { useSyncExternalStore } from 'react';

export const HOUR = 3600;
export const DEFAULT_BALANCE = HOUR; // 1 hour of free chat time when a fan first joins

/** 0h:13m:48s — exactly the reference layout format. 25:30:45 shows as 25h:30m:45s (never days). */
export function formatTC(secs) {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h}h:${String(m).padStart(2, '0')}m:${String(ss).padStart(2, '0')}s`;
}

export function createCreditStore(options = {}) {
  const initial = options.initial ?? DEFAULT_BALANCE;
  const key = options.key ?? 'fanger-time-credit-v1';
  const storage = options.storage === undefined
    ? (typeof localStorage !== 'undefined' ? localStorage : null)
    : options.storage;

  let secs = initial;
  if (storage) {
    try {
      const raw = JSON.parse(storage.getItem(key) || 'null');
      if (raw && Number.isFinite(raw.secs)) secs = Math.max(0, raw.secs);
    } catch { /* corrupted store: fall back to initial */ }
  }

  let active = false;
  let expiredFired = secs <= 0;
  let snapshot = { secs, active, expired: secs <= 0 };
  const refresh = () => { snapshot = { secs, active, expired: secs <= 0 }; };
  const listeners = new Set();
  const expireListeners = new Set();
  const persist = () => { try { storage?.setItem(key, JSON.stringify({ secs })); } catch { /* storage full/unavailable */ } };
  const emit = () => listeners.forEach(l => l());

  const tick = () => {
    if (!active || secs <= 0) return;
    secs -= 1;
    persist();
    refresh();
    emit();
    if (secs <= 0 && !expiredFired) {
      expiredFired = true;
      expireListeners.forEach(l => l());
    }
  };

  if (options.autostart !== false && typeof window !== 'undefined') {
    setInterval(tick, 1000);
  }

  return {
    getState: () => snapshot,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    onExpire: (fn) => { expireListeners.add(fn); return () => expireListeners.delete(fn); },
    setActive: (value) => {
      const next = !!value;
      if (active === next) return;
      active = next;
      refresh();
      emit();
    },
    addSeconds: (n) => {
      secs = Math.max(0, secs + n);
      if (secs > 0) expiredFired = false;
      persist();
      refresh();
      emit();
    },
    tick, // exposed for tests
  };
}

// App-wide singleton: the homepage card and the in-chat strip always show one balance.
export const timeCredit = createCreditStore();

export function useTimeCredit() {
  return useSyncExternalStore(timeCredit.subscribe, timeCredit.getState);
}
