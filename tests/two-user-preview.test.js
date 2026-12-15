import test from 'node:test';
import assert from 'node:assert/strict';
import {EMOJI, initialPreviewState, previewReducer as reduce} from '../src/preview/previewState.js';
const act=(s,type,more={})=>reduce(s,{type,...more});
test('independent composers and shared messages, replies and reset',()=>{
 let s=initialPreviewState(); s=act(s,'draft',{user:'A',value:'Hello'}); s=act(s,'draft',{user:'B',value:'Hi'}); s=act(s,'send',{user:'A'});
 assert.equal(s.messages[0].body,'Hello'); assert.equal(s.drafts.B,'Hi'); s=act(s,'reply',{user:'B',id:s.messages[0].id}); s=act(s,'send',{user:'B'});
 assert.equal(s.messages[1].replyTo,s.messages[0].id); assert.equal(s.replies.B,null); assert.equal(act(s,'reset').messages.length,0);
});
test('one reaction per user per message, switch and toggle; approved set only',()=>{
 assert.equal(EMOJI.length,12); let s=initialPreviewState(); s=act(s,'draft',{user:'A',value:'Hi'}); s=act(s,'send',{user:'A'}); const id=s.messages[0].id;
 s=act(s,'react',{user:'A',id,emoji:'⚽'}); s=act(s,'react',{user:'B',id,emoji:'❤️'}); s=act(s,'react',{user:'A',id,emoji:'🔥'});
 assert.deepEqual(s.messages[0].reactions,{A:'🔥',B:'❤️'}); s=act(s,'react',{user:'A',id,emoji:'🔥'}); assert.equal(s.messages[0].reactions.A,null);
 assert.equal(act(s,'react',{user:'A',id,emoji:'🐈'}),s);
});
test('offline and ended simulations prevent sends and preserve drafts',()=>{
 let s=initialPreviewState(); s=act(s,'draft',{user:'A',value:'unsent'}); s=act(s,'online',{user:'A',value:false}); assert.equal(act(s,'send',{user:'A'}),s);
 s=act(s,'online',{user:'A',value:true}); s=act(s,'room',{value:'ended'}); assert.equal(act(s,'send',{user:'A'}),s); assert.equal(s.drafts.A,'unsent');
});
test('unknown users and missing reply targets cannot produce messages or references',()=>{
 let s=initialPreviewState(); assert.equal(act(s,'draft',{user:'C',value:'bad'}),s); s=act(s,'reply',{user:'A',id:'fake'}); assert.equal(s.replies.A,null);
});
