import {blankCatalogue} from './catalogue.js';

export function memoryStore() {
  const documents = new Map(), blobs = new Map();
  return {
    async read(path = 'catalogue.json', initial = blankCatalogue) {
      const data = documents.get(path) ?? initial();
      return {data:structuredClone(data),etag:String(data.revision)};
    },
    async write(data, etag, path = 'catalogue.json') {
      if (etag !== String(documents.get(path)?.revision ?? 0)) return false;
      documents.set(path,structuredClone(data));
      return true;
    },
    async put(path, data) {
      if (blobs.has(path)) throw Error('Immutable blob exists');
      blobs.set(path,structuredClone(data));
    },
    async get(path) { return blobs.has(path) ? structuredClone(blobs.get(path)) : null; }
  };
}
