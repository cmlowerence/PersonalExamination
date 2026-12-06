import {blankCatalogue} from './catalogue.js';

export function memoryStore() {
  let c = blankCatalogue(); const blobs = new Map();
  return {
    async read() { return { data: structuredClone(c), etag: String(c.revision) }; },
    async write(data, etag) { if (etag !== String(c.revision)) return false; c = structuredClone(data); return true; },
    async put(path, data) { if (blobs.has(path)) throw Error('Immutable blob exists'); blobs.set(path, structuredClone(data)); },
    async get(path) { return blobs.has(path) ? structuredClone(blobs.get(path)) : null; }
  };
}
