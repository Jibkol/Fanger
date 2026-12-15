import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestClubMapping} from '../supabase/functions/_shared/club-resolution.js';
test('unique exact club match is only a disabled, unverified suggestion',()=>{
 const result=suggestClubMapping('Arsenal',[{id:42,name:'Arsenal',type:'club'}]);
 assert.deepEqual(result,{status:'needs_verification',candidate:{provider_team_id:42,display_name:'Arsenal',verified_senior_mens:false,enabled:false}});
});
test('national teams, women, youth, missing ids and non-exact names do not match',()=>{
 for(const row of [{id:2,name:'Arsenal',type:'national'},{id:3,name:'Arsenal Women',type:'club'},{id:4,name:'Arsenal U21',type:'club'},{name:'Arsenal',type:'club'},{id:6,name:'Arsenal Sarandi',type:'club'}]) assert.equal(suggestClubMapping('Arsenal',[row]).status,'not_found');
});
test('duplicate exact results are ambiguous',()=>assert.equal(suggestClubMapping('Arsenal',[{id:1,name:'Arsenal',type:'club'},{id:2,name:'Arsenal',type:'club'}]).status,'ambiguous'));
test('empty or invalid inputs are rejected',()=>assert.equal(suggestClubMapping('',null).status,'invalid'));
