import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyMessageError,messageFailureText,isValidMessageResult} from '../src/lib/messageErrors.js';
test('maps explicit RPC errors without inventing success',()=>{
 const cases={PGRST202:'secure_send_unavailable','42883':'secure_send_unavailable','28000':'not_authenticated','42501':'not_authorized',P0001:'conversation_ended','22023':'invalid_message','22P02':'invalid_message','23514':'invalid_message','23505':'idempotency_conflict'};
 for(const [code,reason] of Object.entries(cases)){assert.equal(classifyMessageError({code}),reason);assert.ok(messageFailureText(reason).length>0);}
});
test('unknown or transport errors do not assert a message was not sent',()=>{
 assert.equal(classifyMessageError({code:'500'}),'send_unconfirmed');
 assert.match(messageFailureText(classifyMessageError({code:'500'})),/could not be confirmed/i);
});

test('success response must match the authenticated sender and room',()=>{
 const row={id:'m',session_id:'room',sender_id:'user',body:'hello',created_at:'2026-01-01T00:00:00Z'};
 assert.equal(isValidMessageResult(row,'room','user'),true);
 assert.equal(isValidMessageResult(row,'other','user'),false);
 assert.equal(isValidMessageResult(row,'room','other'),false);
 assert.equal(isValidMessageResult({...row,id:null},'room','user'),false);
});

test('ended-room feedback does not assert an earlier unconfirmed attempt was not sent',()=>{
 assert.match(messageFailureText('conversation_ended'),/may already have been delivered/);
});
