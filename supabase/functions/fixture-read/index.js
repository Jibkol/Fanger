import {createClient} from 'npm:@supabase/supabase-js@2.57.0';
import {makeReadHandler} from '../_shared/handlers.js';
import {readSnapshot} from '../_shared/runtime.js';
import {validateBounds} from '../_shared/cache.js';
const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const client=url&&key&&Deno.env.get('FANGER_FIXTURES_ENABLED')==='true'?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;
Deno.serve(makeReadHandler({client,read:readSnapshot,validate:validateBounds}));
