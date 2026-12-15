import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFanIdentity, DEMONYMS } from '../src/lib/fanIdentity.js';
test('country identity is explicitly supplied and never inferred',()=>{
  assert.equal(formatFanIdentity('Nigeria','Barcelona'),'Nigerian Culer');
  assert.equal(formatFanIdentity('Mexico','Real Madrid'),'Mexican Madridista');
  assert.equal(formatFanIdentity(undefined,'Barcelona'),'Culer');
});
test('England and United Kingdom remain distinct',()=>{
  assert.equal(DEMONYMS['United Kingdom'][0],'British');
  assert.equal(DEMONYMS.England[0],'English');
});
test('unknown clubs fall back without invented nickname',()=>{
  assert.equal(formatFanIdentity('Nigeria','Example FC'),'Nigerian Example FC supporter');
});
