import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeReactions,nextReaction} from '../src/lib/reactionUtils.js';
test('counts each relevant reaction and identifies the current user selection',()=>{
 const reactions=[{message_id:'a',user_id:'1',emoji:'⚽'},{message_id:'a',user_id:'2',emoji:'⚽'},{message_id:'b',user_id:'1',emoji:'💙'}];
 assert.deepEqual(summarizeReactions(reactions,'a','1'),{counts:{'⚽':2},selected:'⚽'});
});
test('a repeated choice removes the reaction, another changes it',()=>{
 assert.equal(nextReaction('💙','💙'),null);
 assert.equal(nextReaction('💙','⚽'),'⚽');
});
