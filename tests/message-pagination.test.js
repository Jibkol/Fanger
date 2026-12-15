import test from 'node:test'; import assert from 'node:assert/strict';
import {messagePageCursor} from '../src/lib/messagePagination.js';
const row={id:'01234567-89ab-cdef-0123-456789abcdef',created_at:'2026-12-13T20:30:00.123456+00:00'};
test('keyset includes timestamp and id as deterministic tie breaker',()=>{
 assert.equal(messagePageCursor(row),`created_at.gt.${row.created_at},and(created_at.eq.${row.created_at},id.gt.${row.id})`);
});
test('untrusted or malformed filter values are rejected',()=>{
 for(const bad of [{...row,id:'x),evil.eq.true'}, {...row,created_at:'2026-01-01,evil.eq.true'}, {},null]) assert.throws(()=>messagePageCursor(bad),/invalid_message_cursor/);
});

import {collectMessagePages} from '../src/lib/messagePagination.js';
const row2={...row,id:'11234567-89ab-cdef-0123-456789abcdef'};
test('loads multiple pages using a validated cursor without offsets',async()=>{
 const calls=[];
 const result=await collectMessagePages(async q=>{calls.push(q);return {data:calls.length===1?[row,row2]:[],error:null}},2);
 assert.deepEqual(result,{ok:true,messages:[row,row2]});assert.equal(calls[0].cursor,null);
 assert.equal(calls[1].cursor,messagePageCursor(row2));assert.equal(calls[1].pageSize,2);
});
test('falls back to older reply-column schema without losing rows',async()=>{
 const calls=[];
 const result=await collectMessagePages(async q=>{calls.push(q);return q.includeReply?{data:null,error:{code:'42703'}}:{data:[row],error:null}},2);
 assert.deepEqual(result,{ok:true,messages:[row]});assert.equal(calls.length,2);assert.equal(calls[1].includeReply,false);
});
test('duplicate page cursor or backend errors fail without returning partial history',async()=>{
 const repeat=await collectMessagePages(async()=>({data:[row],error:null}),1);
 assert.deepEqual(repeat,{ok:false,reason:'messages_unavailable'});
 const failure=await collectMessagePages(async()=>({data:null,error:{code:'42501'}}),2);
 assert.deepEqual(failure,{ok:false,reason:'messages_unavailable'});
});
test('invalid cursor values cannot be inserted into a subsequent filter',async()=>{
 await assert.rejects(collectMessagePages(async()=>({data:[{...row,id:'bad),injection'}],error:null}),1),/invalid_message_cursor/);
});
