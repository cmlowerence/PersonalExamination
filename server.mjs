import http from 'node:http';
import {createReadStream} from 'node:fs';
import {extname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {createPortal, routes} from './lib/portal.js';
import {memoryStore} from './lib/storage/memory.js';
import {hashPassword} from './lib/auth.js';
import {frontend} from './scripts/frontend.mjs';

const port = Number(process.env.PORT || 4173);
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8'
};
const password = randomBytes(18).toString('base64url');
const portal = createPortal({
  store:memoryStore(),
  local:true,
  env:{ADMIN_USERNAME:'admin', ADMIN_PASSWORD_HASH:hashPassword(password), SESSION_SECRET:randomBytes(32).toString('hex')}
});
const {paths,workerSource} = frontend();

const server = http.createServer(async (request,response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    if (pathname.startsWith('/api/') && routes.has(pathname.slice(5))) {
      return await portal(request,response,pathname.slice(5));
    }
    if (!['GET','HEAD'].includes(request.method)) {
      response.writeHead(405);
      return response.end('Method not allowed');
    }

    const asset = pathname === '/' ? 'index.html' : ['/admin','/admin/'].includes(pathname) ? 'admin/index.html' : pathname.slice(1);
    const file = paths.get(asset);
    const worker = asset === 'sw.js';
    if (!file && !worker) {
      response.writeHead(404);
      return response.end('Not found');
    }
    response.writeHead(200,{
      'Content-Type':types[extname(asset)] || 'application/octet-stream',
      'Cache-Control':'no-cache',
      'X-Content-Type-Options':'nosniff'
    });
    if (request.method === 'HEAD') return response.end();
    if (worker) return response.end(workerSource);
    createReadStream(file).on('error',() => response.destroy()).pipe(response);
  } catch {
    if (!response.headersSent) response.writeHead(400);
    response.end('Bad request');
  }
});

server.listen(port,'127.0.0.1',() => {
  const localPort = server.address().port;
  console.log(`Personal Exam: http://localhost:${localPort}/\nLocal admin: http://localhost:${localPort}/admin/\nUsername: admin\nTemporary password: ${password}\nLocal storage simulation only: server catalogue resets when restarted.`);
});
