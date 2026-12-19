import {ADMIN_REQUEST_LIMIT as maxRequestSize} from '../src/domain/admin-records.js';

export function fail(status, message) {
  throw Object.assign(Error(message), {status});
}

export function requireThat(condition, message) {
  if (!condition) fail(400,message);
}

export function sendJSON(response, status, value) {
  response.statusCode = status;
  response.setHeader('Content-Type','application/json; charset=utf-8');
  response.end(JSON.stringify(value));
}

export async function readJSON(request) {
  let body = request.body;
  if (body === undefined) {
    let size = 0;
    const chunks = [];
    for await (const chunk of request) {
      size += Buffer.byteLength(chunk);
      if (size > maxRequestSize) fail(413,'JSON request exceeds 3.5 MB');
      chunks.push(Buffer.from(chunk));
    }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > maxRequestSize) fail(413,'JSON request exceeds 3.5 MB');
    try { body = JSON.parse(body); }
    catch { fail(400,'Invalid JSON'); }
  }
  requireThat(body && typeof body === 'object' && !Array.isArray(body),'Expected JSON object');
  if (Buffer.byteLength(JSON.stringify(body)) > maxRequestSize) fail(413,'JSON request exceeds 3.5 MB');
  return body;
}
