import test from 'node:test';
import assert from 'node:assert/strict';
import {discussionState} from '../src/fixtures/discussionState.js';
import {fixtureStatus} from '../src/fixtures/status.js';

test('room labels use only explicit server state and archived takes precedence',()=>{
 assert.equal(discussionState({discussion_state:'open'}).key,'open');
 assert.equal(discussionState({discussion_state:'not_open'}).key,'upcoming');
 assert.equal(discussionState({discussion_state:'closed'}).key,'closed');
 assert.equal(discussionState({archived:true,discussion_state:'open'}).key,'archived');
 assert.equal(discussionState({}).key,'unconfirmed');
});
test('match state presentation does not infer availability or invent scores',()=>{
 for(const [state,text] of [['scheduled','Scheduled'],['live','Live'],['full_time','Full-time'],['postponed','Postponed'],['cancelled','Cancelled']])assert.equal(fixtureStatus({status:state}),text);
 assert.equal(fixtureStatus(null),'Status unavailable');
 assert.equal(discussionState({status:'live'}).key,'unconfirmed');
});

test('match details display only explicit supported data',async()=>{
 const {matchDetails}=await import('../src/fixtures/matchDetails.js');
 assert.deepEqual(matchDetails({}),{stats:[],events:[],lineups:[]});
 assert.deepEqual(matchDetails({statistics:[{label:'Shots',value:0},{}],events:[{minute:18,description:'Goal'},{}],lineups:['Player',null]}),{stats:[{label:'Shots',value:'0'}],events:[{minute:'18′',description:'Goal'}],lineups:['Player']});
});
