// Offline process tests: source the guard only. Never connect to Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

function guard(ref, ack) {
  const env = {PATH: process.env.PATH, HOME: process.env.HOME};
  if (ref !== undefined) env.FANGER_STAGING_REF = ref;
  if (ack !== undefined) env.FANGER_STAGING_ACK = ack;
  return spawnSync('bash', ['-c', 'source scripts/staging/guard.sh'], {cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 5000});
}
const ack = 'ISOLATED_STAGING_ONLY';
test('approved staging reference with explicit acknowledgement passes', () => assert.equal(guard('osbybpdzrvgzxzfvubad', ack).status, 0));
test('missing reference, missing acknowledgement, malformed, production and other valid refs fail', () => {
  for (const [ref, confirmation] of [[undefined, ack], ['osbybpdzrvgzxzfvubad', undefined], ['invalid', ack], ['ikpgzbvrjgwztzokwzui', ack], ['aaaaaaaaaaaaaaaaaaaa', ack]]) {
    const result = guard(ref, confirmation);
    assert.notEqual(result.status, 0, `unexpected guard acceptance: ${ref}`);
    assert.equal(result.error, undefined);
  }
});

test('real anonymous Auth script rejects other project references before making requests', () => {
  for (const ref of ['ikpgzbvrjgwztzokwzui', 'abcdefghijklmnopqrst']) {
    const env={PATH:process.env.PATH,HOME:process.env.HOME,FANGER_STAGING_REF:ref,FANGER_STAGING_ACK:'ISOLATED_STAGING_ONLY',FANGER_STAGING_AUTH_WRITES:'YES',VITE_SUPABASE_URL:`https://${ref}.supabase.co`,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'};
    const result=spawnSync(process.execPath,['scripts/staging/check-auth.mjs'],{cwd:new URL('..',import.meta.url),env,encoding:'utf8',timeout:10000});
    assert.equal(result.status,1);assert.match(result.stderr,/Approved isolated staging/);assert.equal(result.error,undefined);
  }
});

test('browser config contains exact staging reference guard (static check only)', async () => {
  const {readFile}=await import('node:fs/promises');
  const text=await readFile(new URL('./staging/playwright.config.mjs', import.meta.url),'utf8');
  assert.match(text, /ref!=='osbybpdzrvgzxzfvubad'/);
});
