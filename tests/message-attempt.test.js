import test from 'node:test'; import assert from 'node:assert/strict'; import {messageAttempt} from '../src/lib/messageAttempt.js';
test('unchanged retries preserve key; changing body, room or reply creates a new key',()=>{
 let count=0;const rand=()=>`uuid-${++count}`;const p={sessionId:'room',body:'hello',replyToId:null};
 const first=messageAttempt(null,p,rand);assert.equal(messageAttempt(first,p,rand),first);assert.equal(count,1);
 assert.notEqual(messageAttempt(first,{...p,body:'changed'},rand).id,first.id);
 assert.notEqual(messageAttempt(first,{...p,sessionId:'another'},rand).id,first.id);
 assert.notEqual(messageAttempt(first,{...p,replyToId:'msg'},rand).id,first.id);
});
test('fails closed when secure random generation is unavailable',()=>{
 assert.throws(()=>messageAttempt(null,{sessionId:'room',body:'hi'},null),/secure_random_unavailable/);
});
