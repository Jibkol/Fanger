import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
const nodeScript='scripts/staging/migration-static-check.mjs';
const run=(args=[])=>spawnSync(process.execPath,[nodeScript,...args],{encoding:'utf8'});
test('static audit inventories ordered versions and blocks unverified send migration',()=>{
  const r=run();assert.equal(r.status,0);const data=JSON.parse(r.stdout);
  assert.equal(data.mode,'static-only-no-database');assert.equal(data.manifest.length,10); // one entry per supabase/migrations/*.sql
  assert.equal(data.ready,false);assert.ok(data.checks.some(x=>x.name.includes('send_fanger_message')&&x.pass));
  assert.ok(data.checks.some(x=>x.name.includes('awaiting security review')&&!x.pass));
  assert.ok(data.manifest.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
  assert.equal(run(['--require-ready']).status,2);
});
test('staging guard rejects missing or production ref without calling network',()=>{
  const call=(env)=>spawnSync('bash',['-c','source scripts/staging/guard.sh'],{encoding:'utf8',env:{PATH:process.env.PATH,...env}});
  assert.notEqual(call({}).status,0);
  assert.notEqual(call({FANGER_STAGING_REF:'ikpgzbvrjgwztzokwzui',FANGER_STAGING_ACK:'ISOLATED_STAGING_ONLY'}).status,0);
  assert.notEqual(call({FANGER_STAGING_REF:'abcdefghijklmnopqrst',FANGER_STAGING_ACK:'ISOLATED_STAGING_ONLY'}).status,0);
  assert.equal(call({FANGER_STAGING_REF:'osbybpdzrvgzxzfvubad',FANGER_STAGING_ACK:'ISOLATED_STAGING_ONLY'}).status,0);
});
test('revised least-privilege draft is guarded and does not grant direct message insert',async()=>{
 const sql=await readFile('supabase/drafts/20261212120000_grants_and_message_metadata.DRAFT.sql','utf8');
 assert.match(sql,/raise exception 'UNREVIEWED DRAFT/i);
 assert.doesNotMatch(sql,/grant\s+insert\s*\([^;]*\)\s+on\s+public\.chat_messages/i);
 assert.match(sql,/has_column_privilege\(r,\s*'public\.chat_messages'/i);
});
test('continuity draft begins with an immediate transaction-aborting guard',async()=>{
 const sql=await readFile('supabase/drafts/20261211100000_chat_continuity_reliability.DRAFT.sql','utf8');
 const uncommented=sql.replace(/^\s*--.*$/gm,'').trim();
 assert.match(uncommented,/^begin\s*;\s*do\s+\$\$\s*begin\s+raise\s+exception/i);
});
