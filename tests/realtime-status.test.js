import test from 'node:test';
import assert from 'node:assert/strict';
import {realtimeNotice,realtimeChannelState} from '../src/lib/realtimeStatus.js';
test('channel errors and timeouts do not claim connectivity',()=>{
 for(const status of ['CHANNEL_ERROR','TIMED_OUT','CLOSED']) assert.equal(realtimeChannelState(status),'unavailable');
 assert.match(realtimeNotice('unavailable'),/unavailable/i);
});
test('subscription needs history reconciliation before it is marked connected',()=>{
 assert.equal(realtimeChannelState('SUBSCRIBED'),'recovering');
 assert.match(realtimeNotice('recovering'),/missed messages/i);
 assert.match(realtimeNotice('history_unavailable'),/could not be loaded/i);
 assert.equal(realtimeNotice('connected'),'');
 assert.equal(realtimeChannelState('unknown'),null);
});
