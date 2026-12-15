// Hosting-provided approximate country only; never return or store an IP address.
export default function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.statusCode=405;return res.end(JSON.stringify({error:'method_not_allowed'}));}
 // Platform metadata is not proof of identity and should never drive authorization.
 const code=process.env.VERCEL==='1'?String(req.headers['x-vercel-ip-country']||'').toUpperCase():'';
 const valid=/^[A-Z]{2}$/.test(code)&&!['XX','ZZ'].includes(code);
 res.statusCode=200;return res.end(JSON.stringify({countryCode:valid?code:null,approximate:true}));
}
