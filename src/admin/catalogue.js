import {api} from '../browser/api.js';

export function createCatalogue(onChange) {
  let state = null;

  async function getExam(id, version) {
    const query = new URLSearchParams({id});
    if (version) query.set('version',version);
    return api('admin?' + query);
  }

  async function backupSnapshot() {
    if (!state) throw Error('Load the catalogue before exporting a backup.');
    const snapshot = structuredClone(state);
    const exams = [];
    for (const record of snapshot.exams) {
      const {draft:working,...metadata} = record;
      const result = await getExam(record.id);
      if (result.metadata.revision !== metadata.revision) throw Error('An examination changed while reading the catalogue. Refresh and retry.');
      const entry = {metadata,exam:result.exam};
      if (working) {
        const draft = await getExam(record.id,'draft');
        if (draft.metadata.revision !== working.revision) throw Error('A working draft changed while reading the catalogue. Refresh and retry.');
        entry.draft = draft;
      }
      exams.push(entry);
    }
    const questionBank = await api('admin?questionBank=1');
    const latest = await api('admin');
    if (latest.revision !== snapshot.revision) throw Error('Catalogue changed while reading it. Refresh and retry.');
    return {
      revision:snapshot.revision,
      backup:{version:2,exportedAt:new Date().toISOString(),categories:snapshot.categories,exams,questionBank}
    };
  }

  return {
    get state() { return state; },
    getExam,
    backupSnapshot,
    clear() { state = null; },
    async refresh() {
      state = await api('admin');
      onChange();
    },
    async mutate(body) {
      if (!state) throw Error('Sign in first.');
      const result = await api('admin', {...body, catalogueRevision:state.revision});
      state = result.catalogue;
      onChange();
      return result;
    },
    async backup() { return (await backupSnapshot()).backup; }
  };
}
