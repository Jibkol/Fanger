// JWT verification is disabled for this machine-to-machine endpoint. It requires
// its own high-entropy FIXTURE_SYNC_SECRET and is disabled unless explicitly enabled.
import {createClient} from 'npm:@supabase/supabase-js@2.57.0';
import {makeSyncHandler} from '../_shared/handlers.js';
import {runScheduledSync} from '../_shared/scheduled-run.js';
const env=Object.fromEntries(['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','HIGHLIGHTLY_API_KEY','FIXTURE_SYNC_SECRET','FANGER_FIXTURES_ENABLED'].map(k=>[k,Deno.env.get(k)]));
const client=env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY?createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}):null;
Deno.serve(makeSyncHandler({env,client,run:runScheduledSync}));
