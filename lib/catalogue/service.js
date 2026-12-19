import {fail} from '../http.js';
import {catalogueView} from './records.js';
import {deleteCategory, saveCategory} from './categories.js';
import {changeStatus, deleteExam, discardDraft, importDrafts, moveExams, readExam, recoverExam, saveBanner, saveCard, saveExam} from './exams.js';

export function createCatalogueService(storage) {
  async function load() {
    const snapshot = await storage.read();
    const {data} = snapshot;
    if (!data || !Number.isSafeInteger(data.revision) || !Array.isArray(data.exams) || !Array.isArray(data.categories)) {
      fail(503,'Catalogue is unavailable');
    }
    return snapshot;
  }

  return {
    async read(route, query) {
      const {data} = await load();
      if (route === 'catalogue') return catalogueView(data,false);
      const admin = route === 'admin';
      if (admin && !query.has('id')) return catalogueView(data,true);
      return readExam(data,storage,query,admin);
    },
    async write(body) {
      const {data,etag} = await load();
      if (body.catalogueRevision !== data.revision) fail(409,'Catalogue changed. Refresh before saving again.');
      const next = structuredClone(data);
      let result;
      let revisions = [];
      switch (body.action) {
        case 'saveCategory': result = saveCategory(next,body); break;
        case 'deleteCategory': deleteCategory(next,body); break;
        case 'saveExam': {
          const entry = saveExam(next,body);
          result = entry.result;
          revisions = [entry.pending];
          break;
        }
        case 'recoverExam': {
          const entry = await recoverExam(next,body,storage);
          if (!entry.pending) return {...entry.result,catalogue:catalogueView(data,true)};
          result = entry.result;
          revisions = [entry.pending];
          break;
        }
        case 'importDrafts': ({result,revisions} = importDrafts(next,body)); break;
        case 'saveCard': await saveCard(next,body,storage); break;
        case 'saveBanner': saveBanner(next,body); break;
        case 'status': await changeStatus(next,body,storage); break;
        case 'discardDraft': discardDraft(next,body); break;
        case 'moveExams': result = moveExams(next,body); break;
        case 'deleteExam': deleteExam(next,body); break;
        default: fail(400,'Unknown action');
      }
      next.revision++;
      if (Buffer.byteLength(JSON.stringify(next)) > 3_000_000) fail(413,'Catalogue size limit reached');
      for (const {path,exam} of revisions) await storage.put(path,exam);
      if (!await storage.write(next,etag)) fail(409,'Concurrent update. Refresh the catalogue and retry.');
      return {...result, catalogue:catalogueView(next,true)};
    }
  };
}
