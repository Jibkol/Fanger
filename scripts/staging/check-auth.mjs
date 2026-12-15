// Creates two real anonymous identities in isolated staging. No tokens, keys or user IDs printed.
import {createClient} from '@supabase/supabase-js';
const ref=process.env.FANGER_STAGING_REF, key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if(ref!=='osbybpdzrvgzxzfvubad' || process.env.FANGER_STAGING_ACK!=='ISOLATED_STAGING_ONLY' || process.env.FANGER_STAGING_AUTH_WRITES!=='YES') throw Error('Approved isolated staging and explicit auth-write acknowledgment required');
let url; try{url=new URL(process.env.VITE_SUPABASE_URL)}catch{throw Error('Valid staging URL required')}
if(url.protocol!=='https:'||url.hostname!==`${ref}.supabase.co`||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)throw Error('URL must match staging project exactly');
if(!key||key.startsWith('sb_secret_'))throw Error('Staging public key required');
try{const c=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString());if(c.role&&c.role!=='anon')throw Error('privileged key')}catch(e){if(e.message==='privileged key')throw Error('Only a publishable/anon key may be used')}
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const a=createClient(url.origin,key,options), b=createClient(url.origin,key,options);
const ra=await a.auth.signInAnonymously(), rb=await b.auth.signInAnonymously();
if(ra.error||rb.error||!ra.data.user?.id||!rb.data.user?.id||ra.data.user.id===rb.data.user.id)throw Error('Anonymous identity creation did not produce distinct sessions; inspect staging Auth configuration');
const [va,vb]=await Promise.all([a.auth.getUser(),b.auth.getUser()]);
if(va.error||vb.error||va.data.user?.id!==ra.data.user.id||vb.data.user?.id!==rb.data.user.id)throw Error('Authenticated identity validation failed');
console.log('PASS: two separate anonymous staging sessions created and validated');
await Promise.all([a.auth.signOut(),b.auth.signOut()]);
// Signing out does not delete the two auth records; use staging-only retention procedures.
