import {createHmac, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';

const COOKIE = 'pe_admin';
const ttl = 8 * 60 * 60;

function equal(a,b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x,y);
}

export function hashPassword(password,salt = randomBytes(16).toString('hex')) {
  return `scrypt:${salt}:${scryptSync(password,salt,64).toString('hex')}`;
}

export function configured(env) {
  return typeof env.ADMIN_USERNAME === 'string' && env.ADMIN_USERNAME.length > 0 &&
    /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.ADMIN_PASSWORD_HASH || '') &&
    /^[a-f0-9]{64,}$/.test(env.SESSION_SECRET || '');
}

export function verifyLogin(user,password,env) {
  if (!configured(env) || typeof user !== 'string' || typeof password !== 'string' || user.length > 200 || password.length > 512) {
    return false;
  }
  const [,salt] = env.ADMIN_PASSWORD_HASH.split(':');
  const passwordMatches = equal(hashPassword(password,salt),env.ADMIN_PASSWORD_HASH);
  return passwordMatches && equal(user,env.ADMIN_USERNAME);
}

function sign(payload,env) {
  return createHmac('sha256',env.SESSION_SECRET)
    .update(payload + '|' + env.ADMIN_PASSWORD_HASH + '|' + env.ADMIN_USERNAME).digest('base64url');
}

export function makeSession(env,now = Date.now()) {
  if (!configured(env)) throw Error('Authentication not configured');
  const payload = Buffer.from(JSON.stringify({
    exp:Math.floor(now / 1000) + ttl, nonce:randomBytes(16).toString('hex')
  })).toString('base64url');
  return payload + '.' + sign(payload,env);
}

export function authorized(request,env,now = Date.now()) {
  if (!configured(env)) return false;
  try {
    const prefix = COOKIE + '=';
    const token = (request.headers.cookie || '').split(';').map(cookie => cookie.trim())
      .find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
    if (!token || token.length > 1000) return false;
    const parts = token.split('.');
    if (parts.length !== 2 || !equal(sign(parts[0],env),parts[1])) return false;
    const payload = JSON.parse(Buffer.from(parts[0],'base64url').toString());
    return Number.isInteger(payload.exp) && payload.exp > Math.floor(now / 1000);
  } catch { return false; }
}

export function sessionCookie(value,local = false) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; ${local ? '' : 'Secure; '}Max-Age=${value ? ttl : 0}`;
}

export function sameOrigin(request,local = false) {
  const host = request.headers.host;
  return typeof host === 'string' && request.headers.origin === (local ? 'http://' : 'https://') + host &&
    request.headers['x-pe-request'] === '1';
}
