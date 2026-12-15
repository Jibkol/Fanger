// Fail closed until reviewed group schema and authorised data service exist.
export default function handler(req,res){res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.statusCode=req.method==='GET'?503:405;res.end(JSON.stringify({error:'groups_unavailable'}));}
