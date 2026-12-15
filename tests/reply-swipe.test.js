import test from 'node:test';
import assert from 'node:assert/strict';
import { updateReplySwipe } from '../src/lib/replySwipe.js';

test('rightward drag follows finger and arms only at threshold',()=>{
  assert.deepEqual(updateReplySwipe(4,2),{mode:'pending',offset:0,armed:false});
  assert.equal(updateReplySwipe(40,3).armed,false);
  assert.equal(updateReplySwipe(68,3).armed,true);
  assert.equal(updateReplySwipe(200,3).offset,72);
});
test('vertical or leftward gestures stay cancelled even if direction changes',()=>{
  assert.equal(updateReplySwipe(5,20).mode,'cancelled');
  assert.equal(updateReplySwipe(-30,2).mode,'cancelled');
  assert.equal(updateReplySwipe(90,3,'cancelled').armed,false);
});
test('a primarily vertical finish does not trigger a reply',()=>{
  assert.equal(updateReplySwipe(80,90,'horizontal').armed,false);
  assert.equal(updateReplySwipe(80,10,'horizontal').armed,true);
});
