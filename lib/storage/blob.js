import { createHash } from 'node:crypto';
import {blankCatalogue} from './catalogue.js';

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const validTag = tag => typeof tag === 'string' && tag.length > 0 && tag !== '*' && !tag.startsWith('W/');
// The optional loader allows SDK behavior to be tested without live credentials.
export function blobStore(env = process.env, sdk = () => import('@vercel/blob')) {
  const prefix = env.VERCEL_ENV === 'production' ? 'production/' : 'preview/';
  const options = () => ({ access: 'private', ...(env.BLOB_READ_WRITE_TOKEN ? { token: env.BLOB_READ_WRITE_TOKEN } : {}) });
  const writeOptions = () => ({ ...options(), contentType: 'application/json', addRandomSuffix: false });
  async function read(path) {
    const { get } = await sdk();
    const result = await get(prefix + path, { ...options(), useCache: false, headers: { 'accept-encoding': 'identity' } });
    if (!result) return null;
    if (result.statusCode !== 200 || !result.stream) throw Error('Unexpected Blob response');
    return { data: await new Response(result.stream).json(), tag: result.blob.etag };
  }
  async function writeDocument(key, data, tag, put) {
    if (!validTag(tag)) throw Error('Document has no usable strong ETag');
    await put(key, JSON.stringify(data), { ...writeOptions(), allowOverwrite: true, ifMatch: tag });
  }
  return {
    async read(path = 'catalogue.json', initial = blankCatalogue) {
      const current = await read(path);
      if (!current) return { data: initial(), etag: null };
      return { data: current.data, etag: { tag: current.tag, digest: digest(current.data), revision: current.data.revision } };
    },
    async write(data, snapshot, path = 'catalogue.json') {
      const key = prefix + path;
      const { put, head, BlobPreconditionFailedError } = await sdk();
      const conflict = e => e instanceof BlobPreconditionFailedError;
      if (snapshot === null) {
        try {
          await put(key, JSON.stringify(data), { ...writeOptions(), allowOverwrite: false });
          return true;
        } catch (e) {
          if (conflict(e) || await read(path)) return false;
          throw e;
        }
      }
      if (validTag(snapshot.tag)) {
        try { await writeDocument(key, data, snapshot.tag, put); return true; }
        catch (e) { if (!conflict(e)) throw e; }
      }
      // Never adopt a fresh ETag for stale content. Bracket a fresh origin GET
      // with metadata reads; retry only if the exact original document survives.
      const before = await head(key, options());
      const current = await read(path);
      const after = await head(key, options());
      const unchanged = !!current && current.data.revision === snapshot.revision && digest(current.data) === snapshot.digest;
      const stable = validTag(before.etag) && before.etag === after.etag;
      console.warn('Document conditional write recovery', { revision: snapshot.revision, currentRevision: current?.data.revision ?? null, unchanged, stable, getHeadMatch: current?.tag === after.etag, originalHeadMatch: snapshot.tag === after.etag });
      if (!unchanged || !stable) return false;
      try { await writeDocument(key, data, after.etag, put); return true; }
      catch (e) { if (conflict(e)) { console.warn('Document conditional retry rejected'); return false; } throw e; }
    },
    async put(path, data) {
      const { put } = await sdk();
      await put(prefix + path, JSON.stringify(data), { ...writeOptions(), allowOverwrite: false });
    },
    async get(path) { return (await read(path))?.data ?? null; }
  };
}
