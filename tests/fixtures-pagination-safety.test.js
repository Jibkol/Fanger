import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchAllPages} from '../server/fixtures/provider.js';

const response=(rows,total,offset,limit)=>({ok:true,headers:{get:()=>null},json:async()=>({data:rows,pagination:{totalCount:total,offset,limit}})});
const options={endpoint:'matches',key:'test-only',limit:2,reserve:async()=>true};
test('inconsistent provider counts cannot establish complete coverage',async()=>{
 for(const [rows,total] of [[[{}],0],[[{},{}],1],[[{}],2]]){
  await assert.rejects(fetchAllPages({...options,fetchImpl:async()=>response(rows,total,0,2)}),{code:'invalid_pagination'});
 }
});
test('reserves before every attempted page and stops before an unreserved request',async()=>{
 let reservations=0,calls=0;
 await assert.rejects(fetchAllPages({...options,reserve:async()=>++reservations===1,fetchImpl:async()=>{calls++;return response([{},{}],3,0,2)}}),{code:'quota'});
 assert.equal(reservations,2);assert.equal(calls,1);
});
test('pagination detects changing totals instead of claiming a complete snapshot',async()=>{
 let calls=0;
 await assert.rejects(fetchAllPages({...options,fetchImpl:async()=>++calls===1?response([{},{}],3,0,2):response([{},{}],4,2,2)}),{code:'invalid_pagination'});
});
test('valid empty day is complete',async()=>{
 const result=await fetchAllPages({...options,fetchImpl:async()=>response([],0,0,2)});
 assert.deepEqual(result.rows,[]);
});
