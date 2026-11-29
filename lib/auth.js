import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const COOKIE='pe_admin';
const ttl=8*60*60;
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);};
export function hashPassword(password,salt=randomBytes(16).toString('hex')){return `scrypt:${salt}:${scryptSync(password,salt,64).toString('hex')}`;}
export function configured(env){return typeof env.ADMIN_USERNAME==='string'&&env.ADMIN_USERNAME.length>0&&/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.ADMIN_PASSWORD_HASH||'')&&/^[a-f0-9]{64,}$/.test(env.SESSION_SECRET||'');}
export function verifyLogin(user,password,env){if(!configured(env)||typeof user!=='string'||typeof password!=='string'||user.length>200||password.length>512)return false;const [,salt]=env.ADMIN_PASSWORD_HASH.split(':');const ok=equal(hashPassword(password,salt),env.ADMIN_PASSWORD_HASH);return ok&&equal(user,env.ADMIN_USERNAME);}
function sign(payload,env){return createHmac('sha256',env.SESSION_SECRET).update(payload+'|'+env.ADMIN_PASSWORD_HASH+'|'+env.ADMIN_USERNAME).digest('base64url');}
export function makeSession(env,now=Date.now()){if(!configured(env))throw Error('Authentication not configured');const payload=Buffer.from(JSON.stringify({exp:Math.floor(now/1000)+ttl,nonce:randomBytes(16).toString('hex')})).toString('base64url');return payload+'.'+sign(payload,env);}
export function authorized(req,env,now=Date.now()){if(!configured(env))return false;try{const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);if(!token||token.length>1000)return false;const parts=token.split('.');if(parts.length!==2||!equal(sign(parts[0],env),parts[1]))return false;const p=JSON.parse(Buffer.from(parts[0],'base64url').toString());return Number.isInteger(p.exp)&&p.exp>Math.floor(now/1000);}catch{return false;}}
export function sessionCookie(value,local=false){return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; ${local?'':'Secure; '}Max-Age=${value?ttl:0}`;}
export function sameOrigin(req,local=false){const host=req.headers.host;return typeof host==='string'&&req.headers.origin===(local?'http://':'https://')+host&&req.headers['x-pe-request']==='1';}
// Secondary warm-instance throttle only. Configure Vercel WAF for distributed rate limiting.
export function makeLimiter(){const buckets=new Map();return (key,now=Date.now())=>{for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);if(buckets.size>=2000&&!buckets.has(key))return false;const v=buckets.get(key)||{count:0,until:now+60_000};if(v.count>=5)return false;v.count++;buckets.set(key,v);return true;};}
