// Static inspection only. No database connection or migration execution.
import {readdir, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const dir=new URL('../../supabase/migrations/',import.meta.url);
const expected=['20261210162026','20261210162356','20261210170000','20261210180000','20261211120000'];
const required=['start_fanger_match','end_fanger_match','leave_fanger_match_queue','get_fanger_match_partner','send_fanger_message','set_fanger_reaction','submit_fanger_report','get_owner_club_goat_counts'];
const checks=[];const warnings=[];
const files=(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort();
const pattern=/^(\d{14})_([a-z0-9_]+)\.sql$/;
const versions=files.map(f=>pattern.exec(f)?.[1]||null);
const ok=(name,pass)=>checks.push({name,pass});
ok('all filenames use 14-digit version and lowercase SQL name',versions.every(Boolean));
ok('migration versions unique',new Set(versions).size===versions.length);
ok('known dependency sequence remains present in order',expected.every((v,i)=>versions[i]===v));
let all='';
const manifest=[];
for(const f of files){const text=await readFile(new URL(f,dir),'utf8');all+='\n'+text;manifest.push({file:f,sha256:createHash('sha256').update(text).digest('hex'),bytes:Buffer.byteLength(text)});}
ok('no migration marked as awaiting security review', !/FANGER_SECURITY_REVIEW_STATUS:\s*UNVERIFIED/i.test(all));
for(const f of required){const present=new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+public\\.${f}\\s*\\(`,'i').test(all);ok(`application RPC declared in migration chain: ${f}`,present);}
const draftFiles=(await readdir(new URL('../../supabase/drafts/',import.meta.url))).filter(f=>f.endsWith('.DRAFT.sql'));
for(const f of draftFiles){const sql=await readFile(new URL(`../../supabase/drafts/${f}`,import.meta.url),'utf8');const uncommented=sql.replace(/^\s*--.*$/gm,'').trim();if(!/^(?:begin\s*;\s*)?do\s+\$\$\s*begin\s+raise\s+exception/i.test(uncommented))warnings.push(`Immediate fail-closed draft guard not detected: ${f}`);}
if(/alter\s+publication\s+supabase_realtime\s+add\s+table\s+public\.chat_messages\s*;/i.test(all))warnings.push('Unconditional message publication addition: review replay or preexisting publication conflicts.');
if(/drop\s+policy/i.test(all))warnings.push('Policy drops exist: inspect replacements and transactional rollout.');
if(/delete\s+from\s+public\./i.test(all))warnings.push('DELETE statements exist inside functions: review purge, queue and reaction behavior.');
if(/on\s+delete\s+cascade/i.test(all))warnings.push('Cascading foreign keys exist: assess deletion and retention consequences.');
warnings.push('Static checks do not parse SQL completely or verify database behavior, RLS, inherited grants, migration ledger, concurrency, connectivity or security.');
console.log(JSON.stringify({mode:'static-only-no-database',manifest,checks,warnings,ready:checks.every(c=>c.pass)},null,2));
if(process.argv.includes('--require-ready') && !checks.every(c=>c.pass))process.exitCode=2;
