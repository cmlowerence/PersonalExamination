import test from 'node:test';
import assert from 'node:assert/strict';
import { blobStore } from '../lib/storage/blob.js';
class Conflict extends Error {}
function fake({ mismatch = false, beforeRetry, duringRetry, rejectRetry = false, empty = false } = {}) {
  let data = empty ? null : { revision: 1, categories: [], exams: [] }, etag = '"one"', writes = 0, heads = 0;
  const sdk = {
    BlobPreconditionFailedError: Conflict,
    async get(path, opts) { assert.equal(opts.useCache, false); assert.equal(opts.headers['accept-encoding'], 'identity'); return data ? { statusCode: 200, stream: new Response(JSON.stringify(data)).body, blob: { etag: mismatch ? '"representation"' : etag } } : null; },
    async head() { heads++; if (heads === 1 && beforeRetry) { data = beforeRetry; etag = '"changed"'; } if (heads === 2 && duringRetry) etag = '"changed-again"'; return { etag }; },
    async put(path, text, opts) { writes++; if (opts.allowOverwrite) { assert.ok(opts.ifMatch); if (opts.ifMatch !== etag || (rejectRetry && writes > 1)) throw new Conflict(); } else if (data) throw new Conflict(); data = JSON.parse(text); etag = '"updated"'; }
  };
  return { store: blobStore({ VERCEL_ENV: 'production' }, async () => sdk), writes: () => writes, data: () => data };
}
async function change(f) { const s = await f.store.read(); return f.store.write({ ...s.data, revision: s.data.revision + 1 }, s.etag); }
test('normal conditional catalogue write', async () => { const f = fake(); assert.equal(await change(f), true); assert.equal(f.writes(), 1); });
test('GET/HEAD mismatch safely retries unchanged catalogue', async () => { const f = fake({mismatch:true}); assert.equal(await change(f), true); assert.equal(f.writes(), 2); assert.equal(f.data().revision,2); });
test('changed revision rejects retry', async () => { const f = fake({mismatch:true,beforeRetry:{revision:2,categories:[],exams:[]}}); assert.equal(await change(f), false); assert.equal(f.writes(),1); });
test('same revision but changed content rejects retry', async () => { const f = fake({mismatch:true,beforeRetry:{revision:1,categories:[{name:'other'}],exams:[]}}); assert.equal(await change(f),false); assert.equal(f.writes(),1); });
test('changing HEAD rejects retry', async () => { const f = fake({mismatch:true,duringRetry:true}); assert.equal(await change(f),false); assert.equal(f.writes(),1); });
test('second conditional rejection does not retry again', async () => { const f = fake({mismatch:true,rejectRetry:true}); assert.equal(await change(f),false); assert.equal(f.writes(),2); });
test('new catalogue uses create-only write', async () => { const f = fake({empty:true}); assert.equal(await change(f),true); assert.equal(f.data().revision,1); });
