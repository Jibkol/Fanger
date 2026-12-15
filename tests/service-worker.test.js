import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function worker(cacheNames) {
  const handlers = new Map(), deleted = [];
  let claimed = false, skipped = false;
  const context = {
    self: { addEventListener: (name, fn) => handlers.set(name, fn), skipWaiting: async () => { skipped = true; }, clients: { claim: async () => { claimed = true; } } },
    caches: { keys: async () => cacheNames, delete: async name => { deleted.push(name); return true; } },
  };
  vm.runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), context);
  const dispatch = async name => { let work; handlers.get(name)({ waitUntil: p => { work = p; } }); await work; };
  return { handlers, deleted, dispatch, state: () => ({ claimed, skipped }) };
}

test('worker does not intercept or cache private, static, navigation or offline requests', async () => {
  const w = await worker([]);
  assert.equal(w.handlers.has('fetch'), false);
});
test('activation removes only legacy FANGER shell caches, preserving unrelated app caches', async () => {
  const w = await worker(['fanger-shell-v1', 'fanger-shell-v2', 'other-app-cache']);
  await w.dispatch('activate');
  assert.deepEqual(w.deleted.sort(), ['fanger-shell-v1', 'fanger-shell-v2']);
  assert.equal(w.state().claimed, true);
});
test('installation asks to activate the security update promptly', async () => {
  const w = await worker([]);
  await w.dispatch('install');
  assert.equal(w.state().skipped, true);
});
