import {createMathRenderer} from '../browser/math.js';
import {readLocalTheme} from '../public/local-store.js';
import {downloadJSON} from '../browser/files.js';
import {mountTabs} from '../browser/components/tabs.js';
import {mountPrompt} from '../browser/components/prompt.js';
import {notify} from '../browser/components/feedback.js';
import {createCatalogue} from './catalogue.js';
import {mountCategories} from './categories.js';
import {mountEditor} from './editor.js';
import {mountExamList} from './exams.js';
import {mountDraftImport} from './imports.js';
import {mountQuestionBank} from './question-bank.js';
import {bankPanel} from './views/question-bank.js';
import {mountRecovery, recoveryPanel} from './recovery.js';
import {mountSession} from './session.js';
import {categoryPanel, editorPanel, examListPanel, promptPanel} from './views/panels.js';
import {actionButton, renderStats} from './views/workspace.js';

const byId = id => document.getElementById(id);
const panels = byId('admin-panels');
panels.innerHTML = categoryPanel() + editorPanel() + examListPanel() + bankPanel() + promptPanel() + recoveryPanel();
const workspace = byId('workspace');
const math = createMathRenderer(document.body);
document.addEventListener('toggle',event => {
  if (event.target instanceof HTMLDetailsElement && event.target.open && event.target.querySelector('.math')) math.render();
},true);
const selectTab = mountTabs(byId('admin-tabs'), id => {
  if (id === 'tab-bank') run(bank.ensure,{title:'Couldn’t load the question bank'});
});
let busy = false;

const catalogue = createCatalogue(() => {
  categories.render();
  editor.fillCategories();
  drafts.fillCategories();
  exams.render();
  bank.fillSources();
  renderStats(byId('admin-stats'), catalogue.state.exams);
});

async function run(work, {source, title} = {}) {
  if (busy) return;
  busy = true;
  source?.setAttribute('aria-busy', 'true');
  try { await work(); }
  catch (error) {
    if (error.status === 401 && !workspace.hidden) session.signOut();
    notify(error.message, {error:true, title});
  } finally {
    source?.removeAttribute('aria-busy');
    busy = false;
  }
}

function onClick(id, work, title) {
  const source = byId(id);
  source.addEventListener('click', () => run(work, {source, title}));
}

function action(label, work, className) {
  return actionButton(label, event => run(work, {source:event.currentTarget}), className);
}

async function save(body) {
  const result = await catalogue.mutate(body);
  notify('Changes saved.');
  return result;
}

const editor = mountEditor({root:panels, catalogue, save, onClick, run, selectTab, math});
const categories = mountCategories({
  form:byId('category-form'), list:byId('categories'), resetButton:byId('cancel-category'), catalogue, run, action, save
});
const exams = mountExamList({
  root:byId('view-exams'), run, math, list:byId('exams'), search:byId('exam-search'), status:byId('status-filter'), categoryFilter:byId('category-filter'),
  catalogue, editor, action, save
});
const drafts = mountDraftImport({form:byId('draft-import-form'), catalogue, run, onImported:exams.showImported});
const bank = mountQuestionBank({root:byId('view-bank'),catalogue,editor,run,math});
onClick('open-question-bank', async () => {
  selectTab('tab-bank');
  await bank.ensure();
  byId('bank-search').focus();
});
const recovery = mountRecovery({root:byId('view-recovery'), catalogue, onClick, onBankChanged:bank.invalidate});
const prompt = mountPrompt(byId('view-prompt'),run,'../exam.schema.json');
prompt.reset();
const session = mountSession({
  form:byId('login'), workspace, panel:byId('login-panel'), logout:byId('logout'), status:byId('session-status'),
  run, refresh:catalogue.refresh,
  resetWorkspace() {
    selectTab('tab-exams');
    catalogue.clear();
    editor.reset();
    categories.reset();
    drafts.reset();
    exams.reset();
    bank.reset();
    recovery.reset();
    prompt.reset();
  }
});

onClick('refresh', async () => {
  await catalogue.refresh();
  if (byId('tab-bank').getAttribute('aria-selected') === 'true') await bank.refresh();
  notify('Catalogue refreshed.');
});
onClick('backup', async () => {
  downloadJSON('personal-exam-catalogue-backup.json', await catalogue.backup());
  notify('Catalogue and examination JSON backup exported.');
});

readLocalTheme().then(theme => {
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
}).catch(() => {});

session.restore();
