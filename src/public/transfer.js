import {assertDecodableFigures} from '../browser/components/figures.js';
import {clearNotice, confirmAction, notify} from '../browser/components/feedback.js';
import {downloadJSON} from '../browser/files.js';
import {validateDB} from '../domain/backup.js';
import {parseJSON, validateExam} from '../domain/exams.js';
import {expire} from '../domain/timing.js';
import {importView} from './views/transfer.js';

export function mountTransfer({root, store, navigate, render, guard, clearError}) {
  const find = selector => root.querySelector(selector);
  let draft = '';
  let request;

  function clearImportFeedback() {
    clearError();
    find('#validation').textContent = '';
    find('#error').hidden = true;
    clearNotice();
  }

  root.addEventListener('input', ({target}) => {
    if (target.id !== 'json') return;
    draft = target.value;
    clearImportFeedback();
  });

  async function importFile(input, file, token) {
    if (input.id === 'exam-file' && file.size > 10_000_000) throw Error('File exceeds 10 MB.');
    const text = await file.text();
    if (!input.isConnected || request !== token) return;
    if (input.id === 'exam-file') {
      draft = find('#json').value = text;
      clearImportFeedback();
      notify('File loaded. Validate or import it.');
      return;
    }
    const next = validateDB(parseJSON(text,Infinity));
    for (const exam of next.exams) await assertDecodableFigures(exam.questions);
    if (!input.isConnected || request !== token) return;
    if (await confirmAction({
      title:'Restore this backup?', message:'This replaces all locally saved exams and attempts with the backup.',
      label:'Restore backup', destructive:true
    })) {
      await store.update(db => { Object.assign(db,next); expire(db); });
      await navigate('home');
      notify('Backup restored.');
    }
  }

  root.addEventListener('change', ({target}) => {
    if (target.id !== 'exam-file' && target.id !== 'backup-file') return;
    const file = target.files[0];
    if (!file) return;
    target.value = '';
    const token = request = Symbol();
    guard(() => importFile(target,file,token));
  });

  function readExam() {
    draft = find('#json').value;
    find('#validation').textContent = '';
    if (!draft.trim()) throw Error('Paste examination JSON or choose a file first.');
    return validateExam(parseJSON(draft));
  }

  return {
    view: message => importView(draft,message),
    actions:{
      async sample(_,source) {
        const response = await fetch('examples/sample-exam.json');
        if (!response.ok) throw Error('Could not load the sample exam.');
        const text = await response.text();
        if (!source.isConnected) return;
        draft = text;
        await navigate('import');
        notify('Sample loaded. Validate or import it.');
      },
      async validate(_,source) {
        const exam = readExam();
        const content = draft;
        await assertDecodableFigures(exam.questions);
        if (!source.isConnected || content !== draft) return;
        clearImportFeedback();
        find('#validation').textContent = `Valid: ${exam.title} · ${exam.questions.length} questions`;
        notify('The examination JSON is valid.');
      },
      async import(_,source) {
        const exam = readExam();
        const content = draft;
        await assertDecodableFigures(exam.questions);
        if (!source.isConnected || content !== draft) return;
        if (store.exam(exam.id)) throw Error('An examination with this ID already exists. Change the exam ID or use the existing exam.');
        await store.update(db => {
          if (db.exams.some(entry => entry.id === exam.id)) throw Error('An examination with this ID already exists.');
          db.exams.push(exam);
        },['exams']);
        draft = '';
        await navigate('detail',exam.id);
        notify('Exam imported successfully.');
      },
      'export-exam': ({exam}) => downloadJSON(`${exam}.json`,store.exam(exam)),
      async delete({exam}) {
        if (!await confirmAction({
          title:'Delete this exam?', message:'The exam and all its attempts will be permanently deleted.',
          label:'Delete exam', destructive:true
        })) return;
        await store.update(db => {
          db.exams = db.exams.filter(entry => entry.id !== exam);
          db.attempts = db.attempts.filter(a => a.examId !== exam);
        });
        await navigate('library');
        notify('Exam deleted.');
      },
      async theme() {
        await store.update(db => { db.theme = db.theme === 'dark' ? 'light' : 'dark'; },[]);
        render();
        find('[data-action=theme]')?.focus();
      },
      backup() { downloadJSON(`personal-exam-backup-${new Date().toISOString().slice(0,10)}.json`,store.data); },
      'raw-backup'() { downloadJSON('personal-exam-recovery.json',store.recovery ?? ''); },
      async reset() {
        if (!await confirmAction({
          title:'Reset local storage?', message:'All local exams, attempts and preferences will be permanently deleted.',
          label:'Reset storage', destructive:true
        })) return;
        await store.reset();
        location.reload();
      }
    }
  };
}
