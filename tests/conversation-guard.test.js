import test from 'node:test'; import assert from 'node:assert/strict';
import {isCurrentConversation} from '../src/lib/conversationGuard.js';
test('asynchronous work is discarded after switch, clear, or unmount',()=>{
 assert.equal(isCurrentConversation(true,'a','a'),true);
 assert.equal(isCurrentConversation(true,'b','a'),false);
 assert.equal(isCurrentConversation(true,null,'a'),false);
 assert.equal(isCurrentConversation(false,'a','a'),false);
 assert.equal(isCurrentConversation(true,null,null),false);
});
