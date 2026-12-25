import {assertDecodableFigures} from '../browser/components/figures.js';
import {api, fetchExam} from '../browser/api.js';
import {isPublicSnapshot, recentExams, snapshotId, snapshotRef} from '../domain/catalogue.js';
import {validateExam} from '../domain/exams.js';
import {progressContent} from './views/progress.js';
import {libraryCards, recentCards} from './views/library.js';

export function mountLibrary(root, store, begin) {
  const find = selector => root.querySelector(selector);
  let request;
  const study = {mode:'test',examId:''};

  function refreshStudy() {
    const content = find('#study-content');
    if (!content) return;
    if (study.examId && !store.exam(study.examId)) study.examId = '';
    content.innerHTML = progressContent(store.data,study.mode,study.examId);
  }

  root.addEventListener('change', ({target}) => {
    if (target.id === 'study-mode') study.mode = target.value;
    else if (target.id === 'study-exam') study.examId = target.value;
    else return;
    refreshStudy();
  });

  function filter(value) {
    const term = value.toLowerCase().trim();
    const {data} = store;
    const exams = data.exams.filter(e => (e.title + ' ' + (e.description || '')).toLowerCase().includes(term));
    find('#library-count').textContent = exams.length + (exams.length === 1 ? ' exam' : ' exams');
    find('#exam-list').innerHTML = libraryCards(data,exams);
  }

  root.addEventListener('input', ({target}) => {
    if (target.id === 'search') filter(target.value);
  });

  async function refreshCatalogue(isCurrent) {
    const catalogue = await api('catalogue');
    if (!isCurrent()) return;
    if (!Array.isArray(catalogue.exams)) throw Error('Invalid catalogue');
    const policies = new Map(catalogue.exams.map(exam => [snapshotId(exam), exam.practiceEnabled === true]));
    if (store.data.exams.some(exam => policies.has(exam.id) && policies.get(exam.id) !== (exam.practiceEnabled === true))) {
      await store.update(db => {
        for (const exam of db.exams) if (policies.has(exam.id)) exam.practiceEnabled = policies.get(exam.id);
      },['exams']);
    }
    return catalogue;
  }

  async function refreshRecent() {
    const cards = find('#recent-exams'), status = find('#recent-status');
    if (!cards || !status) return;
    const id = request = Symbol();
    const current = () => cards.isConnected && request === id;
    cards.innerHTML = recentCards(store.data, recentExams(store.data.exams));
    if (!store.data.exams.some(isPublicSnapshot)) {
      status.textContent = 'Your recent personal exams.';
      return;
    }
    status.textContent = 'Checking publication status…';
    try {
      const before = store.data;
      const catalogue = await refreshCatalogue(current);
      if (!catalogue || !current()) return;
      cards.innerHTML = recentCards(store.data, recentExams(store.data.exams,catalogue));
      if (before !== store.data) refreshStudy();
      status.textContent = 'Showing personal exams and saved copies of currently published versions.';
    } catch {
      if (current()) status.textContent = 'Publication status unavailable. Downloaded public exams remain in My tests.';
    }
  }

  function syncPractice(id, metadata) {
    const enabled = metadata.practiceEnabled === true;
    if (enabled === (store.exam(id)?.practiceEnabled === true)) return;
    return store.update(db => {
      const exam = db.exams.find(entry => entry.id === id);
      if (exam) exam.practiceEnabled = enabled;
    },['exams']);
  }

  async function refreshPractice(id) {
    const ref = snapshotRef(id);
    if (!store.exam(id) || !ref) return;
    let metadata;
    try { ({metadata} = await fetchExam(ref.id,ref.revision,true)); }
    catch { return; } // Saved public snapshots can be used offline or after unpublishing.
    if (store.exam(id) && metadata && snapshotId(metadata) === id) await syncPractice(id,metadata);
  }

  async function startPublic(meta, isCurrent, mode) {
    const out = await fetchExam(meta.id, meta.revision);
    if (!isCurrent()) return;
    if (out.metadata?.id !== meta.id || out.metadata?.revision !== meta.revision) throw Error('Exam version changed. Refresh the catalogue.');
    meta.practiceEnabled = out.metadata.practiceEnabled === true;
    const id = snapshotId(meta);
    if (store.exam(id)) await syncPractice(id,out.metadata);
    if (mode === 'practice' && !meta.practiceEnabled) throw Error('Practice is unavailable for this exam.');
    if (!store.exam(id)) {
      const exam = validateExam({...out.exam, id, practiceEnabled:meta.practiceEnabled});
      await assertDecodableFigures(exam.questions);
      if (!isCurrent()) return;
      await store.update(db => { if (!db.exams.some(entry => entry.id === id)) db.exams.push(exam); },['exams']);
    }
    if (isCurrent()) await begin(id,{mode});
  }

  return {
    study,
    refreshCatalogue,
    refreshRecent,
    refreshPractice,
    startPublic,
    refreshAfterTimeout() {
      const search = find('#search');
      if (search) filter(search.value);
      const completed = find('#dashboard-completed');
      if (completed) {
        const count = store.data.attempts.filter(a => a.finishedAt !== null).length;
        completed.textContent = count;
        find('#dashboard-in-progress').textContent = store.data.attempts.length - count;
        refreshStudy();
        refreshRecent();
      }
    }
  };
}
