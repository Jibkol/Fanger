import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const json = (res, status, body, headers = {}) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Vary', 'Cookie, Origin');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
};

// Enforce a byte limit both on streamed bodies and platform-preparsed JSON.
// This does not replace an upstream proxy/server request-size limit.
const MAX_BODY_BYTES = 12_000;
const readBody = async req => {
  const declared = req.headers['content-length'];
  if (declared !== undefined && (!/^\d+$/.test(String(declared)) || Number(declared) > MAX_BODY_BYTES)) throw new Error('body_too_large');
  let value = req.body;
  if (value === undefined || value === null) {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += data.length;
      if (bytes > MAX_BODY_BYTES) throw new Error('body_too_large');
      chunks.push(data);
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    value = raw ? JSON.parse(raw) : {};
  } else if (typeof value === 'string' || Buffer.isBuffer(value)) {
    if (Buffer.byteLength(value) > MAX_BODY_BYTES) throw new Error('body_too_large');
    const raw = value.toString();
    value = raw ? JSON.parse(raw) : {};
  } else {
    const serialized = JSON.stringify(value);
    if (typeof serialized !== 'string' || Buffer.byteLength(serialized) > MAX_BODY_BYTES) throw new Error('body_too_large');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_body');
  return value;
};

const env = () => {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const keyHex = process.env.OWNER_SESSION_ENCRYPTION_KEY || '';
  const encryptionKey = /^[a-f0-9]{64}$/i.test(keyHex) ? Buffer.from(keyHex, 'hex') : null;
  return { url: url?.replace(/\/$/, ''), anonKey, serviceKey, encryptionKey };
};

const encode = value => Buffer.from(value).toString('base64url');
const decode = value => Buffer.from(value, 'base64url');

function sealSession(session, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
  return `${encode(iv)}.${encode(cipher.getAuthTag())}.${encode(ciphertext)}`;
}

function openSession(value, key) {
  if (!value || value.length > 8000) return null;
  try {
    const [ivPart, tagPart, ciphertextPart] = value.split('.');
    if (!ivPart || !tagPart || !ciphertextPart) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, decode(ivPart));
    decipher.setAuthTag(decode(tagPart));
    const clear = Buffer.concat([decipher.update(decode(ciphertextPart)), decipher.final()]).toString('utf8');
    const session = JSON.parse(clear);
    if (typeof session.access_token !== 'string' || !session.access_token || typeof session.refresh_token !== 'string' || !session.refresh_token || !Number.isFinite(session.expires_at)) return null;
    if (!Number.isFinite(session.cookie_expires_at) || session.cookie_expires_at <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(';').flatMap(part => {
  const i = part.indexOf('=');
  if (i < 0) return [];
  const key = part.slice(0, i).trim();
  if (!key) return [];
  try { return [[key, decodeURIComponent(part.slice(i + 1).trim())]]; }
  catch { return []; } // A malformed, untrusted cookie must not crash the endpoint.
}));

const secureRequest = req => process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https';
const cookieName = req => secureRequest(req) ? '__Host-fanger_owner' : 'fanger_owner';
const pendingName = req => secureRequest(req) ? '__Host-fanger_owner_pending' : 'fanger_owner_pending';
const cookieValue = (req, name, value, maxAge) => `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureRequest(req) ? '; Secure' : ''}`;
const clearCookie = (req, name) => cookieValue(req, name, '', 0);

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  const allowed = process.env.PUBLIC_APP_ORIGIN;
  if (allowed) return origin === allowed.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || (req.headers.host?.startsWith('localhost') ? 'http' : 'https');
  return origin === `${proto}://${req.headers.host}`;
}

function claimsFromJwt(token) {
  try {
    const part = token.split('.')[1];
    return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function authRequest(config, path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${config.url}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: config.anonKey,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, payload };
}

async function adminRequest(config, path, { method = 'GET', body } = {}) {
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { ok: response.ok, status: response.status, payload: await response.json().catch(() => null) };
}

async function adminAuthRequest(config, path, { method = 'GET', body } = {}) {
  const response = await fetch(`${config.url}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, payload };
}

async function ownerRecord(config, userId) {
  const query = `owner_roles?select=user_id,role&user_id=eq.${encodeURIComponent(userId)}&limit=1`;
  const result = await adminRequest(config, query);
  if (!result.ok || !Array.isArray(result.payload)) return { error: true };
  const row = result.payload.find(item => item.user_id === userId && item.role === 'owner');
  return { authorized: Boolean(row) };
}

async function writeAudit(config, actorId, action) {
  if (!config.serviceKey) return false;
  const result = await adminRequest(config, 'owner_audit_log', {
    method: 'POST',
    body: { actor_id: actorId, action, target_type: 'owner_portal', target_id: null },
  });
  return result.ok;
}

async function countRows(config, table, filters = []) {
  const allowed = new Set(['profiles', 'chat_sessions']);
  if (!allowed.has(table)) return { value: null, status: 'unavailable', source: 'not_allowed' };
  const url = new URL(`${config.url}/rest/v1/${table}`);
  url.searchParams.set('select', table === 'profiles' ? 'user_id' : 'id');
  for (const [key, value] of filters) url.searchParams.append(key, value);
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, Prefer: 'count=exact', Range: '0-0' },
    });
    const match = (response.headers.get('content-range') || '').match(/\/(\d+)$/);
    if (!response.ok || !match) return { value: null, status: 'unavailable', source: table };
    return { value: Number(match[1]), status: 'measured', source: table };
  } catch {
    return { value: null, status: 'unavailable', source: table };
  }
}

function validRange(start, end) {
  const from = typeof start === 'string' ? Date.parse(start) : NaN;
  const to = typeof end === 'string' ? Date.parse(end) : NaN;
  return Number.isFinite(from) && Number.isFinite(to) && to > from && to - from <= 367 * 24 * 60 * 60 * 1000
    ? [new Date(from).toISOString(), new Date(to).toISOString()] : null;
}

const requestIpKey = req => {
  const raw = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  return raw.slice(0, 100);
};

// A small per-instance guard supplements (but does not replace) the Auth provider's
// rate limits. Production-grade distributed throttling remains an infrastructure gate.
const loginAttempts = new Map();
function allowLogin(req) {
  const key = requestIpKey(req);
  const now = Date.now();
  const state = loginAttempts.get(key);
  if (!state || now - state.window > 60_000) {
    loginAttempts.set(key, { window: now, count: 1 });
    return true;
  }
  state.count += 1;
  return state.count <= 8;
}

async function verifyOwner(req, config) {
  const allCookies = cookies(req);
  const name = cookieName(req);
  let session = openSession(allCookies[name], config.encryptionKey);
  if (!session) return { error: 'unauthenticated' };
  if (session.expires_at <= Math.floor(Date.now() / 1000) + 30) {
    const refreshed = await authRequest(config, 'token?grant_type=refresh_token', {
      method: 'POST', body: { refresh_token: session.refresh_token },
    });
    if (!refreshed.ok || !refreshed.payload.access_token) return { error: 'unauthenticated' };
    // Refresh the provider token without extending the original eight-hour
    // owner session. Publish the new cookie only after user, MFA and role checks.
    session = {
      access_token: refreshed.payload.access_token,
      refresh_token: refreshed.payload.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(refreshed.payload.expires_in || 3600),
      cookie_expires_at: session.cookie_expires_at,
    };
    if (!session.refresh_token || !Number.isFinite(session.expires_at) || session.cookie_expires_at <= Date.now()) return { error: 'unauthenticated' };
    req.refreshedOwnerSession = session;
  }
  const verified = await authRequest(config, 'user', { token: session.access_token });
  if (!verified.ok || !verified.payload.id) return { error: 'unauthenticated' };
  const claims = claimsFromJwt(session.access_token);
  if (!claims || claims.sub !== verified.payload.id) return { error: 'unauthenticated' };
  if (claims.aal !== 'aal2') {
    // MFA is enforced as soon as a verified authenticator exists. A first-run
    // owner without an enrolled factor keeps the password-verified session.
    const factors = await authRequest(config, 'factors', { token: session.access_token });
    const hasVerifiedTotp = (factors.payload?.factors || []).some(factor => factor.factor_type === 'totp' && factor.status === 'verified');
    if (hasVerifiedTotp) return { error: 'mfa_required' };
  }
  const role = await ownerRecord(config, verified.payload.id);
  if (role.error) return { error: 'backend_unavailable' };
  if (!role.authorized) return { error: 'forbidden' };
  if (session.cookie_expires_at <= Date.now()) return { error: 'unauthenticated' };
  if (req.refreshedOwnerSession) {
    const remainingSeconds = Math.max(0, Math.floor((session.cookie_expires_at - Date.now()) / 1000));
    req.ownerSetCookie = cookieValue(req, name, sealSession(session, config.encryptionKey), remainingSeconds);
  }
  return { user: verified.payload, session };
}

export default async function handler(req, res) {
  const config = env();
  const path = String(req.url || '').split('?')[0].replace(/^\/api\/owner\/?/, '').replace(/\/$/, '');
  const method = req.method || 'GET';
  const mutation = method !== 'GET' && method !== 'HEAD';
  if (mutation && !sameOrigin(req)) return json(res, 403, { error: 'request_origin_rejected' });
  if (method === 'OPTIONS') return json(res, 204, {});
  if (!['setup', 'login', 'mfa', 'logout', 'session', 'overview', 'club-goat-matrix', 'reports', 'reports/review'].includes(path)) return json(res, 404, { error: 'not_found' });

  // First-run, one-time owner setup. No email or credential is built into the
  // product: the first account created here becomes the owner account, and this
  // route closes itself permanently as soon as any owner role exists.
  if (path === 'setup' && method === 'POST') {
    if (!allowLogin(req)) return json(res, 429, { error: 'login_temporarily_limited' });
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_auth_not_configured' });
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'invalid_request' }); }
    const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'invalid_email' });
    if (password.length < 12 || password.length > 1024) return json(res, 400, { error: 'weak_password' });
    const existing = await adminRequest(config, 'owner_roles?select=user_id&limit=2').catch(() => ({ ok: false }));
    if (!existing.ok || !Array.isArray(existing.payload)) return json(res, 503, { error: 'owner_auth_not_configured' });
    if (existing.payload.length > 0) return json(res, 403, { error: 'setup_closed' });
    const created = await adminAuthRequest(config, 'admin/users', { method: 'POST', body: { email, password, email_confirm: true } });
    if (!created.ok || !created.payload?.id) {
      return json(res, created.status === 422 ? 409 : 503, { error: created.status === 422 ? 'email_in_use' : 'owner_auth_not_configured' });
    }
    const userId = created.payload.id;
    const claimed = await adminRequest(config, 'owner_roles', { method: 'POST', body: { user_id: userId, role: 'owner' } }).catch(() => ({ ok: false }));
    if (!claimed.ok) {
      await adminAuthRequest(config, `admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => null);
      return json(res, 503, { error: 'owner_auth_not_configured' });
    }
    // Race guard: if a concurrent setup slipped in first, refuse and remove ours.
    const verify = await adminRequest(config, 'owner_roles?select=user_id&limit=5').catch(() => ({ ok: false }));
    const rows = Array.isArray(verify.payload) ? verify.payload : [];
    if (rows.length !== 1 || rows[0].user_id !== userId) {
      await adminRequest(config, `owner_roles?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => null);
      await adminAuthRequest(config, `admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => null);
      return json(res, 403, { error: 'setup_closed' });
    }
    if (!await writeAudit(config, userId, 'owner_setup')) {
      await adminRequest(config, `owner_roles?user_id=eq.${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => null);
      await adminAuthRequest(config, `admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }).catch(() => null);
      return json(res, 503, { error: 'audit_unavailable' });
    }
    const signIn = await authRequest(config, 'token?grant_type=password', { method: 'POST', body: { email, password } });
    if (!signIn.ok || !signIn.payload.access_token) return json(res, 503, { error: 'owner_auth_not_configured' });
    const session = {
      access_token: signIn.payload.access_token,
      refresh_token: signIn.payload.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(signIn.payload.expires_in || 3600),
      cookie_expires_at: Date.now() + 8 * 60 * 60 * 1000,
    };
    return json(res, 200, { authenticated: true }, { 'Set-Cookie': cookieValue(req, cookieName(req), sealSession(session, config.encryptionKey), 8 * 60 * 60) });
  }
  if (path === 'login' && method === 'POST') {
    if (!allowLogin(req)) return json(res, 429, { error: 'login_temporarily_limited' });
    if (!config.url || !config.anonKey || !config.encryptionKey) return json(res, 503, { error: 'owner_auth_not_configured' });
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'invalid_request' }); }
    const email = typeof body.email === 'string' ? body.email.trim().slice(0, 254) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || password.length < 1 || password.length > 1024) return json(res, 400, { error: 'invalid_credentials' });
    const signIn = await authRequest(config, 'token?grant_type=password', { method: 'POST', body: { email, password } });
    if (!signIn.ok || !signIn.payload.access_token) return json(res, 401, { error: 'access_denied' });
    const session = {
      access_token: signIn.payload.access_token,
      refresh_token: signIn.payload.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(signIn.payload.expires_in || 3600),
      cookie_expires_at: Date.now() + 8 * 60 * 60 * 1000,
    };
    const claims = claimsFromJwt(session.access_token);
    const user = await authRequest(config, 'user', { token: session.access_token });
    if (!user.ok || !user.payload.id || !claims || claims.sub !== user.payload.id) return json(res, 401, { error: 'access_denied' });
    const role = await ownerRecord(config, user.payload.id);
    if (role.error) return json(res, 503, { error: 'owner_auth_not_configured' });
    if (!role.authorized) return json(res, 401, { error: 'access_denied' });
    if (claims.aal !== 'aal2') {
      const factors = await authRequest(config, 'factors', { token: session.access_token });
      const verifiedTotp = (factors.payload?.factors || []).find(factor => factor.factor_type === 'totp' && factor.status === 'verified');
      if (verifiedTotp) {
        // The MFA step is required only when a verified authenticator is
        // enrolled. A first-run owner signs in with the strong password alone.
        const pending = { ...session, factor_id: verifiedTotp.id, cookie_expires_at: Date.now() + 5 * 60 * 1000 };
        return json(res, 200, { mfa_required: true }, { 'Set-Cookie': cookieValue(req, pendingName(req), sealSession(pending, config.encryptionKey), 300) });
      }
    }
    if (!await writeAudit(config, user.payload.id, 'owner_login')) return json(res, 503, { error: 'audit_unavailable' });
    return json(res, 200, { authenticated: true }, { 'Set-Cookie': cookieValue(req, cookieName(req), sealSession(session, config.encryptionKey), 8 * 60 * 60) });
  }

  if (path === 'mfa' && method === 'POST') {
    if (!allowLogin(req)) return json(res, 429, { error: 'verification_temporarily_limited' });
    if (!config.url || !config.anonKey || !config.encryptionKey || !config.serviceKey) return json(res, 503, { error: 'owner_auth_not_configured' });
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'invalid_request' }); }
    const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
    if (!/^\d{6,8}$/.test(code)) return json(res, 400, { error: 'invalid_mfa_code' });
    const pending = openSession(cookies(req)[pendingName(req)], config.encryptionKey);
    if (!pending?.factor_id) return json(res, 401, { error: 'mfa_session_expired' });
    const challenge = await authRequest(config, `factors/${encodeURIComponent(pending.factor_id)}/challenge`, { method: 'POST', token: pending.access_token, body: {} });
    if (!challenge.ok || !challenge.payload.id) return json(res, 401, { error: 'mfa_verification_failed' });
    const verified = await authRequest(config, `factors/${encodeURIComponent(pending.factor_id)}/verify`, {
      method: 'POST', token: pending.access_token, body: { challenge_id: challenge.payload.id, code },
    });
    if (!verified.ok || !verified.payload.access_token) return json(res, 401, { error: 'mfa_verification_failed' });
    const session = {
      access_token: verified.payload.access_token,
      refresh_token: verified.payload.refresh_token || pending.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + Number(verified.payload.expires_in || 3600),
      cookie_expires_at: Date.now() + 8 * 60 * 60 * 1000,
    };
    const claims = claimsFromJwt(session.access_token);
    if (claims?.aal !== 'aal2' || claims.sub !== claimsFromJwt(pending.access_token)?.sub) return json(res, 401, { error: 'mfa_verification_failed' });
    const user = await authRequest(config, 'user', { token: session.access_token });
    if (!user.ok || !user.payload.id) return json(res, 401, { error: 'access_denied' });
    const role = await ownerRecord(config, user.payload.id);
    if (!role.authorized || !await writeAudit(config, user.payload.id, 'owner_mfa_login')) return json(res, 403, { error: 'access_denied' });
    return json(res, 200, { authenticated: true }, {
      'Set-Cookie': [cookieValue(req, cookieName(req), sealSession(session, config.encryptionKey), 8 * 60 * 60), clearCookie(req, pendingName(req))],
    });
  }

  if (path === 'logout' && method === 'POST') {
    let session = null;
    if (config.encryptionKey) session = openSession(cookies(req)[cookieName(req)], config.encryptionKey);
    if (session && config.url && config.anonKey) {
      await authRequest(config, 'logout', { method: 'POST', token: session.access_token }).catch(() => null);
    }
    return json(res, 200, { signed_out: true }, { 'Set-Cookie': [clearCookie(req, cookieName(req)), clearCookie(req, pendingName(req))] });
  }

  if (path === 'session' && method === 'GET') {
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_auth_not_configured' });
    const visitor = !cookies(req)[cookieName(req)] && !cookies(req)[pendingName(req)];
    if (visitor) {
      // Fresh visit: if no owner account exists yet, tell the portal to open
      // the one-time setup form instead of a sign-in form.
      const owners = await adminRequest(config, 'owner_roles?select=user_id&limit=1').catch(() => ({ ok: false }));
      if (owners.ok && Array.isArray(owners.payload) && owners.payload.length === 0) return json(res, 200, { setup_required: true });
    }
    const auth = await verifyOwner(req, config);
    if (req.ownerSetCookie) res.setHeader('Set-Cookie', req.ownerSetCookie);
    if (auth.error === 'unauthenticated') return json(res, 401, { error: 'authentication_required' });
    if (auth.error === 'mfa_required') return json(res, 428, { error: 'owner_mfa_required' });
    if (auth.error === 'forbidden') return json(res, 403, { error: 'access_denied' });
    if (auth.error) return json(res, 503, { error: 'owner_auth_not_configured' });
    return json(res, 200, { authenticated: true, display: 'Authorised owner' });
  }

  if (path === 'club-goat-matrix' && method === 'GET') {
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_api_not_configured' });
    const auth = await verifyOwner(req, config);
    if (req.ownerSetCookie) res.setHeader('Set-Cookie', req.ownerSetCookie);
    if (auth.error === 'unauthenticated') return json(res, 401, { error: 'authentication_required' });
    if (auth.error === 'mfa_required') return json(res, 428, { error: 'owner_mfa_required' });
    if (auth.error === 'forbidden') return json(res, 403, { error: 'access_denied' });
    if (auth.error) return json(res, 503, { error: 'owner_api_not_configured' });
    try {
      const response = await fetch(`${config.url}/rest/v1/rpc/get_owner_club_goat_counts`, {
        method: 'POST',
        headers: {
          apikey: config.serviceKey,
          Authorization: `Bearer ${config.serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      const rows = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(rows)) return json(res, 503, { error: 'club_goat_aggregate_unavailable' });
      const validRows = rows.filter(row => typeof row.club_name === 'string'
        && typeof row.goat_choice === 'string'
        && Number.isInteger(Number(row.fan_count))
        && Number(row.fan_count) >= 5)
        .map(row => ({ club_name: row.club_name, goat_choice: row.goat_choice, fan_count: Number(row.fan_count) }));
      return json(res, 200, {
        status: 'measured',
        generated_at: new Date().toISOString(),
        minimum_cell_size: 5,
        rows: validRows,
        note: 'Only aggregate cells with at least five profiles are returned. Smaller cells are suppressed; an omitted cell is not a measured zero.',
      });
    } catch {
      return json(res, 503, { error: 'club_goat_aggregate_unavailable' });
    }
  }

  if (path === 'reports' && method === 'GET') {
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_api_not_configured' });
    const auth = await verifyOwner(req, config);
    if (req.ownerSetCookie) res.setHeader('Set-Cookie', req.ownerSetCookie);
    if (auth.error === 'unauthenticated') return json(res, 401, { error: 'authentication_required' });
    if (auth.error === 'mfa_required') return json(res, 428, { error: 'owner_mfa_required' });
    if (auth.error === 'forbidden') return json(res, 403, { error: 'access_denied' });
    if (auth.error) return json(res, 503, { error: 'owner_api_not_configured' });
    const result = await fetch(`${config.url}/rest/v1/safety_reports?select=id,created_at,category,details,review_status,reviewer_note,reviewed_at,reported_user_id&order=created_at.desc&limit=100`, {
      headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
    }).catch(() => null);
    const rows = result?.ok ? await result.json().catch(() => null) : null;
    if (!Array.isArray(rows)) return json(res, 503, { error: 'reports_unavailable' });
    return json(res, 200, {
      status: 'measured', generated_at: new Date().toISOString(),
      rows: rows.map(row => ({
        id: row.id, created_at: row.created_at, category: row.category, details: row.details || '',
        review_status: row.review_status, reviewer_note: row.reviewer_note || '', reviewed_at: row.reviewed_at,
        reported_ref: String(row.reported_user_id || '').slice(0, 8),
      })),
      note: 'Reports hold the category and the reporter explanation only. Conversation messages are deleted after the chat ends.',
    });
  }

  if (path === 'reports/review' && method === 'POST') {
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_api_not_configured' });
    const auth = await verifyOwner(req, config);
    if (req.ownerSetCookie) res.setHeader('Set-Cookie', req.ownerSetCookie);
    if (auth.error === 'unauthenticated') return json(res, 401, { error: 'authentication_required' });
    if (auth.error === 'mfa_required') return json(res, 428, { error: 'owner_mfa_required' });
    if (auth.error === 'forbidden') return json(res, 403, { error: 'access_denied' });
    if (auth.error) return json(res, 503, { error: 'owner_api_not_configured' });
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'invalid_request' }); }
    const id = String(body?.id || '');
    const status = String(body?.status || '');
    const note = String(body?.note || '').slice(0, 500);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !['open', 'reviewed', 'dismissed', 'actioned'].includes(status)) return json(res, 400, { error: 'invalid_request' });
    if (!await writeAudit(config, auth.user.id, `report_${status}`)) return json(res, 503, { error: 'audit_unavailable' });
    const update = await adminRequest(config, `safety_reports?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { review_status: status, reviewer_note: note || null, reviewed_at: new Date().toISOString(), reviewed_by: auth.user.id },
    });
    if (!update.ok) return json(res, 503, { error: 'reports_unavailable' });
    return json(res, 200, { ok: true });
  }

  if (path === 'overview' && method === 'GET') {
    if (!config.url || !config.anonKey || !config.serviceKey || !config.encryptionKey) return json(res, 503, { error: 'owner_auth_not_configured' });
    const auth = await verifyOwner(req, config);
    if (req.ownerSetCookie) res.setHeader('Set-Cookie', req.ownerSetCookie);
    if (auth.error === 'unauthenticated') return json(res, 401, { error: 'authentication_required' });
    if (auth.error === 'mfa_required') return json(res, 428, { error: 'owner_mfa_required' });
    if (auth.error === 'forbidden') return json(res, 403, { error: 'access_denied' });
    if (auth.error) return json(res, 503, { error: 'owner_api_unavailable' });
    const params = new URL(req.url, `https://${req.headers.host || 'owner.invalid'}`).searchParams;
    const currentRange = validRange(params.get('from'), params.get('to'));
    const previousRange = validRange(params.get('previous_from'), params.get('previous_to'));
    const profileCount = await countRows(config, 'profiles');
    const activeChats = await countRows(config, 'chat_sessions', [
      ['status', 'eq.active'], ['expires_at', `gt.${new Date().toISOString()}`],
    ]);
    const newProfiles = currentRange ? await countRows(config, 'profiles', [
      ['created_at', `gte.${currentRange[0]}`], ['created_at', `lt.${currentRange[1]}`],
    ]) : { value: null, status: 'unavailable', source: 'invalid_date_range' };
    const previousProfiles = previousRange ? await countRows(config, 'profiles', [
      ['created_at', `gte.${previousRange[0]}`], ['created_at', `lt.${previousRange[1]}`],
    ]) : { value: null, status: 'unavailable', source: 'comparison_not_requested' };
    const timestamp = new Date().toISOString();
    const metric = (result, source = result.source) => ({ ...result, source, updated_at: timestamp });
    return json(res, 200, {
      status: 'partial_data',
      generated_at: timestamp,
      message: 'Only metrics backed by the existing database schema are measured. Other sources remain unavailable.',
      metrics: {
        registered_fans: metric(profileCount, 'public.profiles · exact row count'),
        new_registrations: { ...metric(newProfiles, 'public.profiles.created_at'), comparison: metric(previousProfiles, 'previous equivalent period') },
        active_chat_sessions: metric(activeChats, 'public.chat_sessions · active and not expired; not a live socket count'),
        unique_visitors: { value: null, status: 'not_configured', source: 'visitor analytics not configured', updated_at: null },
        daily_active_fans: { value: null, status: 'not_configured', source: 'no activity event stream', updated_at: null },
        weekly_active_fans: { value: null, status: 'not_configured', source: 'no activity event stream', updated_at: null },
        monthly_active_fans: { value: null, status: 'not_configured', source: 'no activity event stream', updated_at: null },
        fans_online: { value: null, status: 'not_configured', source: 'no realtime heartbeat telemetry', updated_at: null },
        countries_represented: { value: null, status: 'not_configured', source: 'no privacy-reviewed coarse location aggregate', updated_at: null },
        adsense_revenue: { value: null, status: 'not_configured', source: 'AdSense API not configured', updated_at: null },
        infrastructure_expenses: { value: null, status: 'not_configured', source: 'no expense ledger', updated_at: null },
        net_operating_result: { value: null, status: 'not_configured', source: 'revenue and expense sources not connected', updated_at: null },
      },
      sources: {
        profiles: profileCount.status,
        chat_sessions: activeChats.status,
        visitors: 'not_configured',
        activity: 'not_configured',
        realtime: 'health_unverified',
        adsense: 'not_configured',
        expenses: 'not_configured',
      },
    });
  }

  return json(res, 405, { error: 'method_not_allowed' }, { Allow: path === 'session' || path === 'overview' || path === 'club-goat-matrix' || path === 'reports' ? 'GET' : 'POST' });
}

export const __test = { sealSession, openSession, claimsFromJwt, sameOrigin, cookieValue, cookieName };
