import {api} from '../browser/api.js';

export function createCatalogue(onChange) {
  let state = null;

  async function getExam(id) {
    return api('admin?id=' + encodeURIComponent(id));
  }

  return {
    get state() { return state; },
    getExam,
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
    async backup() {
      if (!state) throw Error('Load the catalogue before exporting a backup.');
      const snapshot = structuredClone(state);
      const exams = [];
      for (const exam of snapshot.exams) {
        const result = await getExam(exam.id);
        if (result.metadata.revision !== exam.revision) throw Error('An examination changed during backup. Refresh and retry.');
        exams.push({metadata:exam, exam:result.exam});
      }
      const latest = await api('admin');
      if (latest.revision !== snapshot.revision) throw Error('Catalogue changed during backup. Refresh and retry.');
      const questionBank = await api('admin?questionBank=1');
      return {version:2, exportedAt:new Date().toISOString(), categories:snapshot.categories, exams, questionBank};
    }
  };
}
