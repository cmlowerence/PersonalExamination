import { createHash } from 'node:crypto';
const blank = () => ({ revision: 0, categories: [], exams: [] });
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const validTag = tag => typeof tag === 'string' && tag.length > 0 && tag !== '*' && !tag.startsWith('W/');
export function memoryStore() {
  let c = blank(); const blobs = new Map();
  return {
    async read() { return { data: structuredClone(c), etag: String(c.revision) }; },
    async write(data, etag) { if (etag !== String(c.revision)) return false; c = structuredClone(data); return true; },
    async put(path, data) { if (blobs.has(path)) throw Error('Immutable blob exists'); blobs.set(path, structuredClone(data)); },
    async get(path) { return blobs.has(path) ? structuredClone(blobs.get(path)) : null; }
  };
}
// The optional loader allows SDK behavior to be tested without live credentials.
export function blobStore(env = process.env, sdk = () => import('@vercel/blob')) {
  const prefix = env.VERCEL_ENV === 'production' ? 'production/' : 'preview/';
  const key = prefix + 'catalogue.json';
  const options = () => ({ access: 'private', ...(env.BLOB_READ_WRITE_TOKEN ? { token: env.BLOB_READ_WRITE_TOKEN } : {}) });
  const writeOptions = () => ({ ...options(), contentType: 'application/json', addRandomSuffix: false });
  async function read(path) {
    const { get } = await sdk();
    const result = await get(prefix + path, { ...options(), useCache: false, headers: { 'accept-encoding': 'identity' } });
    if (!result) return null;
    if (result.statusCode !== 200 || !result.stream) throw Error('Unexpected Blob response');
    return { data: await new Response(result.stream).json(), tag: result.blob.etag };
  }
  async function writeCatalogue(data, tag, put) {
    if (!validTag(tag)) throw Error('Catalogue has no usable strong ETag');
    await put(key, JSON.stringify(data), { ...writeOptions(), allowOverwrite: true, ifMatch: tag });
  }
  return {
    async read() {
      const current = await read('catalogue.json');
      if (!current) return { data: blank(), etag: null };
      return { data: current.data, etag: { tag: current.tag, digest: digest(current.data), revision: current.data.revision } };
    },
    async write(data, snapshot) {
      const { put, head, BlobPreconditionFailedError } = await sdk();
      const conflict = e => e instanceof BlobPreconditionFailedError;
      if (snapshot === null) {
        try {
          await put(key, JSON.stringify(data), { ...writeOptions(), allowOverwrite: false });
          return true;
        } catch (e) {
          if (conflict(e) || await read('catalogue.json')) return false;
          throw e;
        }
      }
      if (validTag(snapshot.tag)) {
        try { await writeCatalogue(data, snapshot.tag, put); return true; }
        catch (e) { if (!conflict(e)) throw e; }
      }
      // Never adopt a fresh ETag for stale content. Bracket a fresh origin GET
      // with metadata reads; retry only if the exact original document survives.
      const before = await head(key, options());
      const current = await read('catalogue.json');
      const after = await head(key, options());
      const unchanged = !!current && current.data.revision === snapshot.revision && digest(current.data) === snapshot.digest;
      const stable = validTag(before.etag) && before.etag === after.etag;
      console.warn('Catalogue conditional write recovery', { revision: snapshot.revision, currentRevision: current?.data.revision ?? null, unchanged, stable, getHeadMatch: current?.tag === after.etag, originalHeadMatch: snapshot.tag === after.etag });
      if (!unchanged || !stable) return false;
      try { await writeCatalogue(data, after.etag, put); return true; }
      catch (e) { if (conflict(e)) { console.warn('Catalogue conditional retry rejected'); return false; } throw e; }
    },
    async put(path, data) {
      const { put } = await sdk();
      await put(prefix + path, JSON.stringify(data), { ...writeOptions(), allowOverwrite: false });
    },
    async get(path) { return (await read(path))?.data ?? null; }
  };
}
