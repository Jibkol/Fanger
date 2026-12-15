import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChatMessages } from '../src/lib/chatMessages.js';

test('history and realtime overlap is deduplicated by server ID', () => {
  const a = { id: 'a', createdAt: '2026-01-01T00:00:00Z', text: 'one' };
  const b = { id: 'b', createdAt: '2026-01-01T00:00:01Z', text: 'two' };
  assert.deepEqual(mergeChatMessages([b], [a, b]), [a, b]);
});

test('messages sharing a timestamp have deterministic ID ordering', () => {
  const b = { id: 'b', createdAt: '2026-01-01T00:00:00Z' };
  const a = { id: 'a', createdAt: '2026-01-01T00:00:00Z' };
  assert.deepEqual(mergeChatMessages([b], [a]), [a, b]);
});

test('incoming duplicate replaces stale copy without mutating input', () => {
  const original = [{ id: 'a', createdAt: '2026-01-01T00:00:00Z', text: 'old' }];
  const updated = { ...original[0], text: 'new' };
  assert.deepEqual(mergeChatMessages(original, [updated]), [updated]);
  assert.equal(original[0].text, 'old');
});

test('orders equal seconds by microseconds even when fractional precision differs',()=>{
 const earlier={id:'z',createdAt:'2026-01-01T00:00:00Z'};
 const later={id:'a',createdAt:'2026-01-01T00:00:00.000001Z'};
 assert.deepEqual(mergeChatMessages([later],[earlier]),[earlier,later]);
});
test('orders different offsets by instant and breaks equal instants by ID',()=>{
 const first={id:'a',createdAt:'2026-01-01T01:00:00+01:00'};
 const same={id:'b',createdAt:'2026-01-01T00:00:00Z'};
 const later={id:'c',createdAt:'2026-01-01T00:00:00.000001+00:00'};
 assert.deepEqual(mergeChatMessages([later,same],[first]),[first,same,later]);
});
test('messages without a valid server time sort after timed messages deterministically',()=>{
 const unknown={id:'a',createdAt:null}, timed={id:'z',createdAt:'2026-01-01T00:00:00Z'};
 assert.deepEqual(mergeChatMessages([unknown],[timed]),[timed,unknown]);
});
