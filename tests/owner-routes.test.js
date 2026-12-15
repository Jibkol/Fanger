import test from 'node:test'; import assert from 'node:assert/strict';
import {isOwnerPath,ownerRouteSegment} from '../src/lib/ownerRoutes.js';
test('owner and owner-portal aliases route to the same protected shell',()=>{
 for(const root of ['/owner','/owner-portal']){
  assert.equal(isOwnerPath(root),true);assert.equal(ownerRouteSegment(root),'');
  assert.equal(isOwnerPath(`${root}/safety`),true);assert.equal(ownerRouteSegment(`${root}/safety`),'safety');
 }
});
test('lookalike paths do not enter owner shell',()=>{
 for(const p of ['/ownerish','/owner-portalish','/api/owner','/']) assert.equal(isOwnerPath(p),false);
});
