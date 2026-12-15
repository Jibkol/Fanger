import test from 'node:test'; import assert from 'node:assert/strict';
import {acquireSingleFlight} from '../src/lib/singleFlight.js';
test('same-tick attempts cannot acquire twice, and release permits later attempts',()=>{
 const ref={current:false},first=acquireSingleFlight(ref);assert.equal(typeof first,'function');
 assert.equal(acquireSingleFlight(ref),null);first();assert.equal(ref.current,false);
 const second=acquireSingleFlight(ref);assert.equal(typeof second,'function');
 first();assert.equal(ref.current,true);second();assert.equal(ref.current,false);
});
