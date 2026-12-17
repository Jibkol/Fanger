import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCreditStore, formatTC, HOUR } from '../src/timeCredit/creditStore.js';

test('formatTC matches the reference format exactly', () => {
  assert.equal(formatTC(828), '0h:13m:48s');   // the reference screenshot value
  assert.equal(formatTC(3600), '1h:00m:00s');  // one full hour
  assert.equal(formatTC(45), '0h:00m:45s');
  assert.equal(formatTC(0), '0h:00m:00s');
});

test('hours never become days: 25:30:45 shows as 25h:30m:45s', () => {
  assert.equal(formatTC(25 * 3600 + 30 * 60 + 45), '25h:30m:45s');
  assert.ok(!formatTC(26 * 3600).includes('d'));
});

test('clock ticks only while active and pauses instantly when inactive', () => {
  const store = createCreditStore({ initial: HOUR, storage: null, autostart: false });
  store.tick();
  assert.equal(store.getState().secs, HOUR);       // inactive: no consumption
  store.setActive(true);
  store.tick();
  assert.equal(store.getState().secs, HOUR - 1);   // connected: running
  store.setActive(false);
  store.tick();
  assert.equal(store.getState().secs, HOUR - 1);   // disconnected: frozen
});

test('one completed ad adds exactly one hour', () => {
  const store = createCreditStore({ initial: 1234, storage: null, autostart: false });
  store.addSeconds(HOUR);
  assert.equal(store.getState().secs, 1234 + 3600);
});

test('zero balance auto-terminates exactly once and can be re-armed by adding time', () => {
  let expires = 0;
  const store = createCreditStore({ initial: 2, storage: null, autostart: false });
  store.onExpire(() => { expires += 1; });
  store.setActive(true);
  store.tick(); store.tick(); store.tick(); store.tick();
  assert.equal(store.getState().secs, 0);
  assert.equal(store.getState().expired, true);
  assert.equal(expires, 1);                        // fired once despite extra ticks
  store.addSeconds(HOUR);                          // watch an ad for more time
  assert.equal(store.getState().expired, false);
  for (let i = 0; i < 3600; i++) store.tick();
  assert.equal(expires, 2);                        // re-armed
});

test('balance persists locally and survives a reload; conversation changes never reset it', () => {
  const fake = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  const a = createCreditStore({ initial: HOUR, storage: fake, autostart: false });
  a.setActive(true);
  for (let i = 0; i < 90; i++) a.tick();           // 1.5 minutes in a conversation
  const b = createCreditStore({ initial: HOUR, storage: fake, autostart: false }); // "reload"
  assert.equal(b.getState().secs, HOUR - 90);      // resumes from remaining balance
});

test('adding time while running accumulates above one hour (hours accumulate)', () => {
  const store = createCreditStore({ initial: 25 * 3600 + 30 * 60 + 45, storage: null, autostart: false });
  store.addSeconds(HOUR);
  assert.equal(formatTC(store.getState().secs), '26h:30m:45s');
});
