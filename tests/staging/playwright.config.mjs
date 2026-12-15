import { defineConfig } from '@playwright/test';
const ref=process.env.FANGER_STAGING_REF;
if (ref!=='osbybpdzrvgzxzfvubad' || process.env.FANGER_STAGING_ACK!=='ISOLATED_STAGING_ONLY' || process.env.FANGER_STAGING_BROWSER_WRITES!=='YES') throw Error('Isolated staging reference and explicit write acknowledgment required');
let url; try { url=new URL(process.env.VITE_SUPABASE_URL); } catch { throw Error('Valid staging VITE_SUPABASE_URL required'); }
if(url.protocol!=='https:' || url.hostname!==`${ref}.supabase.co` || url.username || url.password || url.port || url.pathname!=='/' || url.search || url.hash) throw Error('Supabase URL does not match the staging reference');
const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if(!key || key.startsWith('sb_secret_'))throw Error('A staging publishable key is required; never provide a secret key');
// Older JWT keys can encode a role; reject privileged role claims without printing it.
try { const claims=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString()); if(claims.role && claims.role!=='anon')throw Error('privileged key'); } catch(e) { if(e.message==='privileged key')throw Error('A publishable/anon key is required'); }
export default defineConfig({testDir:'.',testMatch:['two-users.spec.js','message-rpc.spec.js'],workers:1,reporter:'list',timeout:60000,globalTimeout:180000,outputDir:'/tmp/fanger-staging-playwright',use:{baseURL:'http://127.0.0.1:4199',headless:true,trace:'off',screenshot:'off',video:'off'},webServer:{command:'./node_modules/.bin/vite --host 127.0.0.1 --port 4199 --strictPort',cwd:'../..',url:'http://127.0.0.1:4199',reuseExistingServer:false,timeout:30000}});
