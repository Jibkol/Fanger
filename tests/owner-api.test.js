import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { __test } from '../api/owner/[...path].js';

const key = Buffer.from('0123456789abcdef0123456789abcdef');

function mockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value = '') { this.body = value; },
  };
}

async function invoke(url, method = 'GET', headers = {}, body = {}) {
  const req = { url, method, headers, body, async *[Symbol.asyncIterator]() {} };
  const res = mockResponse();
  await handler(req, res);
  return res;
}

async function withOwnerEnv(run) {
  const names = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'OWNER_SESSION_ENCRYPTION_KEY', 'PUBLIC_APP_ORIGIN'];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://unit-test.invalid', SUPABASE_PUBLISHABLE_KEY: 'test-public-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key', OWNER_SESSION_ENCRYPTION_KEY: key.toString('hex'),
    PUBLIC_APP_ORIGIN: 'https://owner.test',
  });
  try { await run(); }
  finally { for (const name of names) { if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name]; } }
}

const token = (sub, aal='aal1') => `header.${Buffer.from(JSON.stringify({ sub, aal, exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url')}.signature`;

test('owner session cookie is authenticated encryption and expires', () => {
  const value = __test.sealSession({ access_token: 'access', refresh_token: 'refresh', expires_at: 1, cookie_expires_at: Date.now() + 60_000 }, key);
  assert.equal(__test.openSession(value, key).access_token, 'access');
  const parts = value.split('.');
  parts[2] = `${parts[2][0] === 'A' ? 'B' : 'A'}${parts[2].slice(1)}`;
  assert.equal(__test.openSession(parts.join('.'), key), null);
  const expired = __test.sealSession({ access_token: 'access', refresh_token: 'refresh', expires_at: 1, cookie_expires_at: Date.now() - 1 }, key);
  assert.equal(__test.openSession(expired, key), null);
  assert.equal(__test.openSession(value, Buffer.alloc(32, 1)), null);
});

test('protected overview fails closed without an owner cookie', async () => {
  const before = { ...process.env };
  process.env.SUPABASE_URL = 'https://unit-test.invalid';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'test-public-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.OWNER_SESSION_ENCRYPTION_KEY = key.toString('hex');
  try {
    const res = await invoke('/api/owner/overview');
    assert.equal(res.statusCode, 401);
    assert.deepEqual(JSON.parse(res.body), { error: 'authentication_required' });
    assert.equal(res.headers['cache-control'], 'no-store, private');
  } finally {
    for (const name of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'OWNER_SESSION_ENCRYPTION_KEY']) {
      if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
    }
  }
});

test('state-changing owner requests without a same-origin header are rejected', async () => {
  const res = await invoke('/api/owner/logout', 'POST', { host: 'fanger.example', 'x-forwarded-proto': 'https' });
  assert.equal(res.statusCode, 403);
  assert.deepEqual(JSON.parse(res.body), { error: 'request_origin_rejected' });
});

test('unknown owner API routes return no implementation details', async () => {
  const res = await invoke('/api/owner/not-a-route');
  assert.equal(res.statusCode, 404);
  assert.deepEqual(JSON.parse(res.body), { error: 'not_found' });
});

test('valid owner password login requires a verified MFA step before session issuance', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    const ownerId = 'owner-user-id';
    globalThis.fetch = async url => {
      const path = String(url);
      if (path.includes('token?grant_type=password')) return Response.json({ access_token: token(ownerId), refresh_token: 'refresh-one', expires_in: 3600 });
      if (path.endsWith('/auth/v1/user')) return Response.json({ id: ownerId, email: 'private@example.test' });
      if (path.includes('/rest/v1/owner_roles?')) return Response.json([{ user_id: ownerId, role: 'owner' }]);
      if (path.endsWith('/auth/v1/factors')) return Response.json({ factors: [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }] });
      throw new Error(`Unexpected request ${path}`);
    };
    try {
      const res = await invoke('/api/owner/login','POST',{origin:'https://owner.test',host:'owner.test','x-forwarded-proto':'https'}, { email: 'private@example.test', password: 'secret' });
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body), { mfa_required: true });
      const cookie = res.headers['set-cookie'];
      assert.match(cookie, /__Host-fanger_owner_pending=/);
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /Secure/);
      assert.match(cookie, /SameSite=Strict/);
      assert.doesNotMatch(cookie, /access_token|refresh-one/);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('authenticated non-owner is denied before any business data query', async () => {
  await withOwnerEnv(async () => {
    const originalFetch=globalThis.fetch;
    const userId='ordinary-user-id';
    const session=__test.sealSession({access_token:token(userId,'aal2'),refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,cookie_expires_at:Date.now()+60_000},key);
    let queriedBusinessData=false;
    globalThis.fetch=async url=>{
      const path=String(url);
      if(path.endsWith('/auth/v1/user'))return Response.json({id:userId});
      if(path.includes('/rest/v1/owner_roles?'))return Response.json([{user_id:userId,role:'analyst'}]);
      if(path.includes('/rest/v1/profiles?')||path.includes('/rest/v1/chat_sessions?'))queriedBusinessData=true;
      throw new Error(`Unexpected request ${path}`);
    };
    try{
      const res=await invoke('/api/owner/overview','GET',{host:'owner.test','x-forwarded-proto':'https',cookie:`__Host-fanger_owner=${encodeURIComponent(session)}`});
      assert.equal(res.statusCode,403);
      assert.deepEqual(JSON.parse(res.body),{error:'access_denied'});
      assert.equal(queriedBusinessData,false);
    }finally{globalThis.fetch=originalFetch;}
  });
});

test('club GOAT aggregate requires authenticated AAL2 owner access and never returns profile rows', async () => {
  await withOwnerEnv(async () => {
    const originalFetch=globalThis.fetch;
    const ownerId='owner-user-id';
    const session=__test.sealSession({access_token:token(ownerId,'aal2'),refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,cookie_expires_at:Date.now()+60_000},key);
    const seen=[];
    globalThis.fetch=async(url,options={})=>{
      const path=String(url);seen.push({path,options});
      if(path.endsWith('/auth/v1/user'))return Response.json({id:ownerId});
      if(path.includes('/rest/v1/owner_roles?'))return Response.json([{user_id:ownerId,role:'owner'}]);
      if(path.endsWith('/rest/v1/rpc/get_owner_club_goat_counts'))return Response.json([
        {club_name:'Chelsea',goat_choice:'Lionel Messi',fan_count:7},
        {club_name:'Arsenal',goat_choice:'Cristiano Ronaldo',fan_count:4},
      ]);
      throw new Error(`Unexpected data source ${path}`);
    };
    try{
      const res=await invoke('/api/owner/club-goat-matrix','GET',{host:'owner.test','x-forwarded-proto':'https',cookie:`__Host-fanger_owner=${encodeURIComponent(session)}`});
      assert.equal(res.statusCode,200);
      const payload=JSON.parse(res.body);
      assert.equal(payload.minimum_cell_size,5);
      assert.deepEqual(payload.rows,[{club_name:'Chelsea',goat_choice:'Lionel Messi',fan_count:7}]);
      assert.equal(JSON.stringify(payload).includes('user_id'),false);
      assert.equal(JSON.stringify(payload).includes('nickname'),false);
      assert.equal(seen.some(item=>item.path.includes('/rest/v1/profiles?')),false);
      assert.equal(seen.some(item=>item.path.includes('/rest/v1/chat_messages')),false);
      assert.equal(seen.filter(item=>item.path.includes('/rpc/get_owner_club_goat_counts')).length,1);
    }finally{globalThis.fetch=originalFetch;}
  });
});

test('club GOAT aggregate denies unauthenticated callers before invoking the aggregate function', async () => {
  await withOwnerEnv(async () => {
    const originalFetch=globalThis.fetch;
    let aggregateCalled=false;
    globalThis.fetch=async url=>{
      const path=String(url);
      if(path.endsWith('/auth/v1/user'))return Response.json({id:'owner-user-id'});
      if(path.includes('/rest/v1/owner_roles?'))return Response.json([{user_id:'owner-user-id',role:'owner'}]);
      if(path.includes('/rpc/get_owner_club_goat_counts'))aggregateCalled=true;
      throw new Error(`Unexpected request ${path}`);
    };
    try{
      const res=await invoke('/api/owner/club-goat-matrix');
      assert.equal(res.statusCode,401);
      assert.equal(aggregateCalled,false);
    }finally{globalThis.fetch=originalFetch;}
  });
});

test('overview measures only existing profile and active-session counts, never chat contents', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    const ownerId='owner-user-id';
    const session=__test.sealSession({access_token:token(ownerId,'aal2'),refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,cookie_expires_at:Date.now()+60_000},key);
    const seen=[];
    globalThis.fetch=async(url,options={})=>{
      const path=String(url);seen.push(path);
      if(path.endsWith('/auth/v1/user'))return Response.json({id:ownerId});
      if(path.includes('/rest/v1/owner_roles?'))return Response.json([{user_id:ownerId,role:'owner'}]);
      if(path.includes('/rest/v1/profiles?')){
        const count=path.includes('created_at')?'5':'0';
        return new Response(null,{status:200,headers:{'content-range':`0-0/${count}`}});
      }
      if(path.includes('/rest/v1/chat_sessions?'))return new Response(null,{status:200,headers:{'content-range':'0-0/2'}});
      throw new Error(`Unexpected data source ${path}`);
    };
    try{
      const res=await invoke('/api/owner/overview?from=2026-12-01T00%3A00%3A00.000Z&to=2026-12-10T00%3A00%3A00.000Z','GET',{host:'owner.test','x-forwarded-proto':'https',cookie:`__Host-fanger_owner=${encodeURIComponent(session)}`});
      assert.equal(res.statusCode,200);
      const payload=JSON.parse(res.body);
      assert.equal(payload.metrics.registered_fans.value,0);
      assert.equal(payload.metrics.registered_fans.status,'measured');
      assert.equal(payload.metrics.new_registrations.value,5);
      assert.equal(payload.metrics.active_chat_sessions.value,2);
      assert.equal(payload.metrics.fans_online.status,'not_configured');
      assert.equal(seen.some(path=>path.includes('chat_messages')),false);
    }finally{globalThis.fetch=originalFetch;}
  });
});

test('second-factor verification issues an owner cookie only after AAL2 and audits the login', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    const ownerId = 'owner-user-id';
    const pendingValue = __test.sealSession({ access_token: token(ownerId), refresh_token: 'refresh-one', expires_at: Math.floor(Date.now()/1000)+3600, cookie_expires_at: Date.now()+60_000, factor_id: 'factor-1' }, key);
    let auditWritten = false;
    globalThis.fetch = async (url, options={}) => {
      const path = String(url);
      if (path.endsWith('/factors/factor-1/challenge')) return Response.json({ id: 'challenge-1' });
      if (path.endsWith('/factors/factor-1/verify')) return Response.json({ access_token: token(ownerId,'aal2'), refresh_token: 'refresh-two', expires_in: 3600 });
      if (path.endsWith('/auth/v1/user')) return Response.json({ id: ownerId });
      if (path.includes('/rest/v1/owner_roles?')) return Response.json([{ user_id: ownerId, role: 'owner' }]);
      if (path.endsWith('/rest/v1/owner_audit_log') && options.method === 'POST') { auditWritten=true; return new Response(null,{status:204}); }
      throw new Error(`Unexpected request ${path}`);
    };
    try {
      const res = await invoke('/api/owner/mfa','POST',{origin:'https://owner.test',host:'owner.test','x-forwarded-proto':'https',cookie:`__Host-fanger_owner_pending=${encodeURIComponent(pendingValue)}`},{code:'123456'});
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body), { authenticated: true });
      assert.equal(auditWritten, true);
      const setCookie = res.headers['set-cookie'];
      assert.equal(Array.isArray(setCookie), true);
      assert.match(setCookie[0], /__Host-fanger_owner=/);
      assert.match(setCookie[0], /HttpOnly/);
      assert.match(setCookie[1], /__Host-fanger_owner_pending=/);
      assert.match(setCookie[1], /Max-Age=0/);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('owner cookie requires a finite expiration and ignores malformed cookie encodings', async () => {
  for (const expiration of [undefined, null, 'later']) {
    const sealed=__test.sealSession({access_token:'access',refresh_token:'refresh',expires_at:1,cookie_expires_at:expiration},key);
    assert.equal(__test.openSession(sealed,key),null);
  }
  await withOwnerEnv(async()=>{
    const res=await invoke('/api/owner/session','GET',{host:'owner.test','x-forwarded-proto':'https',cookie:'__Host-fanger_owner=%E0%A4%A'});
    assert.equal(res.statusCode,401);
  });
});

test('refresh preserves absolute session expiry and only sets cookie after role verification', async () => {
  await withOwnerEnv(async()=>{
    const originalFetch=globalThis.fetch, id='owner-id', expiry=Date.now()+90_000;
    const session=__test.sealSession({access_token:token(id,'aal2'),refresh_token:'old',expires_at:1,cookie_expires_at:expiry},key);
    let ownerAllowed=true;
    globalThis.fetch=async url=>{
      const path=String(url);
      if(path.includes('token?grant_type=refresh_token'))return Response.json({access_token:token(id,'aal2'),refresh_token:'new',expires_in:3600});
      if(path.endsWith('/auth/v1/user'))return Response.json({id});
      if(path.includes('/rest/v1/owner_roles?'))return Response.json(ownerAllowed?[{user_id:id,role:'owner'}]:[]);
      throw new Error('Unexpected request');
    };
    try {
      const headers={host:'owner.test','x-forwarded-proto':'https',cookie:`__Host-fanger_owner=${encodeURIComponent(session)}`};
      let res=await invoke('/api/owner/session','GET',headers); assert.equal(res.statusCode,200);
      const value=decodeURIComponent(res.headers['set-cookie'].split(';')[0].split('=')[1]);
      assert.equal(__test.openSession(value,key).cookie_expires_at,expiry);
      assert.ok(Number(res.headers['set-cookie'].match(/Max-Age=(\d+)/)[1])<=90);
      ownerAllowed=false; res=await invoke('/api/owner/session','GET',headers); assert.equal(res.statusCode,403); assert.equal(res.headers['set-cookie'],undefined);
    } finally {globalThis.fetch=originalFetch;}
  });
});

test('owner login rejects oversized or non-object preparsed requests before authentication', async () => {
  await withOwnerEnv(async()=>{
    const originalFetch=globalThis.fetch;
    let requests=0;
    globalThis.fetch=async()=>{requests++; throw new Error('must not reach provider');};
    try {
      const headers={origin:'https://owner.test',host:'owner.test','x-forwarded-proto':'https','x-forwarded-for':'203.0.113.123'};
      const oversized=await invoke('/api/owner/login','POST',headers,{email:'x',password:'a'.repeat(12_001)});
      assert.equal(oversized.statusCode,400);
      const malformed=await invoke('/api/owner/login','POST',headers,[]);
      assert.equal(malformed.statusCode,400);
      const declared=await invoke('/api/owner/login','POST',{...headers,'content-length':'12001'},{email:'x',password:'a'});
      assert.equal(declared.statusCode,400);
      assert.equal(requests,0);
    } finally { globalThis.fetch=originalFetch; }
  });
});

test('first-run setup creates the owner account, audits it and issues a session', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    const newOwner = 'new-owner-id';
    let claimedRole = false;
    globalThis.fetch = async (url, init = {}) => {
      const path = String(url);
      const method = init.method || 'GET';
      if (path.includes('/rest/v1/owner_roles?') && path.includes('limit=2')) return Response.json([]);
      if (path.endsWith('/auth/v1/admin/users') && method === 'POST') return Response.json({ id: newOwner });
      if (path.endsWith('/rest/v1/owner_roles') && method === 'POST') { claimedRole = true; return new Response(null, { status: 201 }); }
      if (path.includes('/rest/v1/owner_roles?') && path.includes('limit=5')) return Response.json([{ user_id: newOwner }]);
      if (path.includes('/rest/v1/owner_audit_log')) return new Response(null, { status: 201 });
      if (path.includes('token?grant_type=password')) return Response.json({ access_token: token(newOwner), refresh_token: 'refresh-one', expires_in: 3600 });
      throw new Error(`Unexpected request ${method} ${path}`);
    };
    try {
      const res = await invoke('/api/owner/setup', 'POST', { origin: 'https://owner.test', host: 'owner.test', 'x-forwarded-proto': 'https' }, { email: 'owner@example.test', password: 'a-strong-setup-password' });
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body), { authenticated: true });
      assert.ok(claimedRole);
      const cookie = res.headers['set-cookie'];
      assert.match(cookie, /__Host-fanger_owner=/);
      assert.match(cookie, /HttpOnly/);
      assert.doesNotMatch(cookie, /access_token|refresh-one/);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('one-time setup is refused once an owner account exists', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    let requests = 0;
    globalThis.fetch = async () => { requests += 1; return Response.json([{ user_id: 'existing-owner' }]); };
    try {
      const res = await invoke('/api/owner/setup', 'POST', { origin: 'https://owner.test', host: 'owner.test', 'x-forwarded-proto': 'https' }, { email: 'late@example.test', password: 'a-strong-late-password' });
      assert.equal(res.statusCode, 403);
      assert.deepEqual(JSON.parse(res.body), { error: 'setup_closed' });
      assert.equal(requests, 1);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('setup rejects weak passwords and malformed emails before touching the provider', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    let requests = 0;
    globalThis.fetch = async () => { requests += 1; throw new Error('must not reach provider'); };
    try {
      const headers = { origin: 'https://owner.test', host: 'owner.test', 'x-forwarded-proto': 'https' };
      const weak = await invoke('/api/owner/setup', 'POST', headers, { email: 'owner@example.test', password: 'short' });
      assert.equal(weak.statusCode, 400);
      assert.deepEqual(JSON.parse(weak.body), { error: 'weak_password' });
      const badEmail = await invoke('/api/owner/setup', 'POST', headers, { email: 'not-an-email', password: 'a-strong-setup-password' });
      assert.equal(badEmail.statusCode, 400);
      assert.deepEqual(JSON.parse(badEmail.body), { error: 'invalid_email' });
      assert.equal(requests, 0);
    } finally { globalThis.fetch = originalFetch; }
  });
});

test('session offers one-time setup to fresh visitors when no owner exists', async () => {
  await withOwnerEnv(async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async url => {
      const path = String(url);
      if (path.includes('/rest/v1/owner_roles?')) return Response.json([]);
      throw new Error(`Unexpected request ${path}`);
    };
    try {
      const res = await invoke('/api/owner/session', 'GET', { host: 'owner.test', 'x-forwarded-proto': 'https' });
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body), { setup_required: true });
    } finally { globalThis.fetch = originalFetch; }
  });
});
