// Construct a static-only deployment source. No api/, server/, supabase/, secrets,
// git metadata or tests are copied. Generate afresh before review/deployment.
import {cp,mkdir,rm,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const out=path.join(root,'frontend-staging');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const item of ['src','public','config','index.html','package.json','package-lock.json','vite.config.js'])await cp(path.join(root,item),path.join(out,item),{recursive:true});
const cfg=JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8'));
// This package has no server routes. Only preserve browser navigation rewrites.
delete cfg.headers;
await writeFile(path.join(out,'vercel.json'),JSON.stringify(cfg,null,2)+'\n');
await writeFile(path.join(out,'.gitignore'),'node_modules/\ndist/\n.env*\n');
console.log('Prepared frontend-staging without backend source or environment files.');
