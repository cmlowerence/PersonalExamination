import {STORAGE, freshDB, validateDB} from '../domain/backup.js';

export function openLocalStore() {
  let storage;
  let raw = null;
  let data = freshDB();
  let error = '';

  function reload() {
    storage = window.localStorage;
    raw = storage.getItem(STORAGE);
    data = raw === null ? freshDB() : validateDB(JSON.parse(raw));
    error = '';
  }

  const store = {
    get data() { return data; },
    get recovery() { return raw; },
    get error() { return error; },
    exam: id => data.exams.find(exam => exam.id === id),
    attempt: id => data.attempts.find(attempt => attempt.id === id),
    reload,
    reportError(message) { error = message; },
    update(change) {
      if (error) throw Error(error);
      if (storage.getItem(STORAGE) !== raw) throw Error('Data changed in another tab. Refresh this page before continuing.');
      const next = structuredClone(data);
      change(next);
      const saved = JSON.stringify(next);
      storage.setItem(STORAGE, saved);
      data = next;
      raw = saved;
    },
    reset() { window.localStorage.removeItem(STORAGE); }
  };

  try {
    reload();
    if (raw === null) store.update(() => {});
  } catch (cause) {
    error = `Local data could not be opened: ${cause.message}. Your original data has not been deleted.`;
  }
  return store;
}
