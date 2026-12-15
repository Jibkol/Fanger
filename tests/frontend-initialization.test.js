import test from 'node:test';
import assert from 'node:assert/strict';
import {createOptionalClient} from '../src/lib/optionalClient.js';
import {fixtureStatus} from '../src/fixtures/status.js';
import {screenForPath} from '../src/lib/navigation.js';

test('missing or invalid backend configuration fails closed without a render-time throw',()=>{
 let calls=0;const broken=()=>{calls++;throw new Error('bad configuration')};
 assert.equal(createOptionalClient('', 'key', broken),null);
 assert.equal(calls,0);
 assert.equal(createOptionalClient('https://example.invalid','key',broken),null);
 assert.equal(calls,1);
});
test('valid client creation preserves the authentication configuration',()=>{
 const client={};let options;const result=createOptionalClient('https://example.invalid','key',(_url,_key,opts)=>{options=opts;return client});
 assert.equal(result,client);assert.deepEqual(options.auth,{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true});
});
test('profile and the primary navigation routes map to appropriate states',()=>{
 assert.equal(screenForPath('/profile',true),'profile');assert.equal(screenForPath('/profile',false),'onboard');
 for(const [path,screen] of [['/dashboard','dashboard'],['/chat','chat'],['/group-chat','group'],['/fixtures','fixtures']])assert.equal(screenForPath(path,true),screen);
});

test('fixture status does not infer a result from the clock',()=>{
 assert.equal(fixtureStatus({status:'postponed'}),'Postponed');
 assert.equal(fixtureStatus({status:'cancelled'}),'Cancelled');
 assert.equal(fixtureStatus({}),'Status unavailable');
});
