import {authorized, configured, verifyLogin, makeSession, sessionCookie, sameOrigin} from './auth.js';
import {makeLimiter} from './rate-limit.js';
import {fail, readJSON, sendJSON} from './http.js';
import {blobStore} from './storage/blob.js';
import {createCatalogueService} from './catalogue/service.js';
import {createQuestionBank} from './catalogue/question-bank.js';

export const routes = new Set(['admin','catalogue','exam','login','logout','session']);

export function createPortal({store,env = process.env,local = false} = {}) {
  const storage = store || blobStore(env);
  const catalogue = createCatalogueService(storage);
  const bank = createQuestionBank(storage);
  const limit = makeLimiter();

  async function login(request, response) {
    if (request.method !== 'POST') fail(405,'Method not allowed');
    if (!configured(env)) fail(503,'Administrator authentication is not configured');
    const ip = String(request.headers['x-vercel-forwarded-for'] || request.socket?.remoteAddress || 'unknown').slice(0,200);
    if (!limit(ip)) fail(429,'Too many attempts. Try again later.');
    const body = await readJSON(request);
    if (!verifyLogin(body.username,body.password,env)) fail(401,'Invalid credentials');
    response.setHeader('Set-Cookie',sessionCookie(makeSession(env),local));
    return {authenticated:true};
  }

  async function handle(request, response, route) {
    const method = request.method;
    const query = new URL(request.url,'http://local').searchParams;
    if (!['GET','POST'].includes(method)) fail(405,'Method not allowed');
    if (method === 'POST' && (!sameOrigin(request,local) || !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || ''))) {
      fail(403,'Same-origin JSON request required');
    }

    if (route === 'login') return login(request,response);
    if (route === 'session') {
      if (method !== 'GET') fail(405,'Method not allowed');
      return {authenticated:authorized(request,env)};
    }
    if (route === 'logout') {
      if (method !== 'POST') fail(405,'Method not allowed');
      response.setHeader('Set-Cookie',sessionCookie('',local));
      return {ok:true};
    }

    if (route === 'admin' && !authorized(request,env)) fail(401,'Administrator login required');
    if (route !== 'admin' && method !== 'GET') fail(405,'Method not allowed');
    if (!routes.has(route)) fail(404,'Unknown endpoint');
    if (route === 'admin' && query.get('questionBank') === '1') {
      return method === 'GET' ? bank.read() : bank.write(await readJSON(request));
    }
    if (method === 'GET') return catalogue.read(route,query);
    return catalogue.write(await readJSON(request));
  }

  return async (request,response,route) => {
    response.setHeader('Cache-Control','no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    try { sendJSON(response,200,await handle(request,response,route)); }
    catch (error) {
      if (!error.status) console.error('Portal request failed:',error.name);
      sendJSON(response,error.status || 503,{error:error.status ? error.message : 'Service unavailable. Check storage configuration and usage.'});
    }
  };
}

export const portal = createPortal();
