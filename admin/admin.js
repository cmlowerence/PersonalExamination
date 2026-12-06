import {STORAGE, examLanguages, parseJSON, uid, validateExam} from '../src/engine.js?v=1.2.0';
import {api} from '../src/catalogue.js?v=1.2.0';
import {mountTabs} from '../src/ui.js?v=1.2.0';
import {clearNotice, confirmAction, notify} from '../src/feedback.js?v=1.2.0';

const $ = id => document.getElementById(id);
const login = $('login');
const categoryForm = $('category-form');
const examForm = $('exam-form');
const json = $('exam-json');
const file = $('exam-file');
const categorySelect = examForm.elements.categoryId;
const previewOutput = $('preview-output');
const editorError = $('exam-error');
const selectTab = mountTabs($('admin-tabs'));
const {badgeOne, badgeTwo, displayOrder} = examForm.elements;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

let state = null;
let editedCategory = null;
let editedExam = null;
let editorRevision = null;
let originalCard;
let busy = false;

function clearEditorIssue(field) {
  if (editorError.hidden) return;
  if (field && !field.hasAttribute('aria-invalid')) return;
  editorError.hidden = true;
  for (const control of [json, categorySelect, badgeOne, badgeTwo, displayOrder]) {
    control.removeAttribute('aria-invalid');
    const description = (control.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== editorError.id);
    if (description.length) control.setAttribute('aria-describedby', description.join(' '));
    else control.removeAttribute('aria-describedby');
  }
  clearNotice();
}

function editorIssue(field, error) {
  field.setAttribute('aria-invalid', 'true');
  const description = field.getAttribute('aria-describedby');
  field.setAttribute('aria-describedby', description ? description + ' ' + editorError.id : editorError.id);
  editorError.textContent = error.message;
  editorError.hidden = false;
  throw error;
}

function authenticated(ok) {
  $('session-status').hidden = true;
  $('login-panel').hidden = ok;
  $('workspace').hidden = !ok;
  $('logout').hidden = !ok;
  if (ok) return;
  selectTab('tab-exams');
  state = editedCategory = editedExam = editorRevision = null;
  originalCard = undefined;
  $('save-card').hidden = true;
  resetValidatedForm(login);
  resetValidatedForm(categoryForm);
  examForm.reset();
  clearEditorIssue();
  json.value = '';
  previewOutput.replaceChildren();
  $('exams').replaceChildren();
  $('categories').replaceChildren();
}

async function run(work, {source, title} = {}) {
  if (busy) return;
  busy = true;
  source?.setAttribute('aria-busy', 'true');
  try {
    await work();
  } catch (error) {
    if (error.status === 401 && !$('workspace').hidden) {
      authenticated(false);
      login.elements.username.focus();
    }
    notify(error.message, {error: true, title});
  } finally {
    source?.removeAttribute('aria-busy');
    busy = false;
  }
}

function action(label, work, className = 'secondary') {
  const button = element('button', label, className);
  button.type = 'button';
  button.addEventListener('click', () => run(work, {source: button}));
  return button;
}

function categoryLabel(category) {
  const parent = state.categories.find(c => c.id === category.parentId);
  return parent ? `${parent.name} / ${category.name}` : category.name;
}

function fillSelects() {
  const categories = [...state.categories].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const selected = categorySelect.value;
  categorySelect.replaceChildren(new Option('Choose category', ''), ...categories.map(c => new Option(categoryLabel(c), c.id)));
  if (categories.some(c => c.id === selected)) categorySelect.value = selected;

  const parent = categoryForm.elements.parentId;
  const previousParent = parent.value;
  const topLevel = categories.filter(c => !c.parentId && c.id !== editedCategory);
  parent.replaceChildren(new Option('No parent (top-level)', ''), ...topLevel.map(c => new Option(c.name, c.id)));
  if (topLevel.some(c => c.id === previousParent)) parent.value = previousParent;
}

function stats() {
  const root = $('admin-stats');
  const published = state.exams.filter(exam => exam.status === 'published').length;
  root.replaceChildren();
  for (const [label, count] of [['Total exams', state.exams.length], ['Published', published], ['Drafts', state.exams.length - published]]) {
    const card = element('div', undefined, 'panel');
    card.append(element('span', label), element('strong', String(count)));
    root.append(card);
  }
}

function drawCategories() {
  const root = $('categories');
  root.replaceChildren();
  for (const category of [...state.categories].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b)))) {
    const row = element('div', undefined, 'admin-row');
    row.append(element('strong', categoryLabel(category)), element('p', `Order: ${category.order}`, 'muted'));

    const buttons = element('div', undefined, 'actions');
    buttons.append(action('Edit', () => {
      editedCategory = category.id;
      fillSelects();
      categoryForm.elements.name.value = category.name;
      categoryForm.elements.parentId.value = category.parentId || '';
      categoryForm.elements.order.value = category.order;
      categoryForm.elements.name.focus();
    }), action('Delete', async () => {
      if (!await confirmAction({
        title: 'Delete category?', message: `Delete “${category.name}”? Only empty categories can be deleted.`,
        label: 'Delete category', destructive: true
      })) return;
      await mutate({action: 'deleteCategory', id: category.id});
      if (editedCategory === category.id) resetCategory();
      categoryForm.elements.name.focus();
    }, 'danger'));
    row.append(buttons);
    root.append(row);
  }
  if (!state.categories.length) root.append(element('p', 'Create your first category above.', 'muted'));
}

function drawExams() {
  const root = $('exams');
  const term = $('exam-search').value.trim().toLowerCase();
  const status = $('status-filter').value;
  const exams = [...state.exams].sort((a, b) => a.displayOrder - b.displayOrder || b.updatedAt.localeCompare(a.updatedAt))
    .filter(e => (!status || e.status === status) && e.title.toLowerCase().includes(term));
  root.replaceChildren();
  for (const exam of exams) {
    const row = element('article', undefined, 'admin-row');
    row.dataset.examId = exam.id;
    const category = state.categories.find(c => c.id === exam.categoryId);
    const published = exam.status === 'published';
    row.append(element('h3', exam.title));
    const details = element('p', undefined, 'admin-row-details');
    details.append(element('span', exam.status.toUpperCase(), 'exam-type'), element('span', `${exam.questionCount} questions · ${category ? categoryLabel(category) : 'Uncategorized'}`));
    for (const badge of exam.badges) details.append(element('span', badge, 'exam-badge'));
    details.append(element('span', 'Order ' + exam.displayOrder));
    row.append(details);
    const buttons = element('div', undefined, 'actions');
    buttons.append(
      action('Edit JSON', () => loadExam(exam, false)),
      action('Duplicate', () => loadExam(exam, true)),
      action('Download JSON', async () => {
        const result = await api('admin?id=' + encodeURIComponent(exam.id));
        download(exam.title + '.json', result.exam);
      }),
      action(published ? 'Unpublish' : 'Publish', async () => {
        if (!await confirmAction({
          title: published ? 'Unpublish exam?' : 'Publish exam?',
          message: published ? `Remove “${exam.title}” from the public catalogue?` : `Make “${exam.title}” available in the public catalogue?`,
          label: published ? 'Unpublish exam' : 'Publish exam'
        })) return;
        await mutate({action: 'status', id: exam.id, status: published ? 'draft' : 'published'});
        focusExamList(exam.id);
      }, published ? 'secondary' : 'primary'),
      action('Delete', async () => {
        if (!await confirmAction({
          title: 'Delete exam?', message: `Remove “${exam.title}” from the server catalogue? Visitors keep any copies they have already saved.`,
          label: 'Delete exam', destructive: true
        })) return;
        await mutate({action: 'deleteExam', id: exam.id});
        if (editedExam === exam.id) resetExam();
        focusExamList();
      }, 'danger')
    );
    row.append(buttons);
    root.append(row);
  }
  if (!root.children.length) root.append(element('p', 'No examinations match.', 'muted'));
}

function focusExamList(id) {
  const row = [...$('exams').children].find(node => node.dataset.examId === id);
  (row?.querySelector('button') || $('exam-search')).focus();
}

function render() {
  fillSelects();
  stats();
  drawCategories();
  drawExams();
}

function resetCategory() {
  editedCategory = null;
  resetValidatedForm(categoryForm);
  if (state) fillSelects();
}

function resetExam() {
  editedExam = editorRevision = null;
  originalCard = undefined;
  examForm.reset();
  clearEditorIssue();
  $('editor-title').textContent = 'New examination';
  $('save-card').hidden = true;
  previewOutput.replaceChildren();
  if (state) fillSelects();
}

async function loadExam(exam, duplicate) {
  const result = await api('admin?id=' + encodeURIComponent(exam.id));
  if (result.metadata.revision !== exam.revision) throw Error('Exam changed. Refresh and reopen it.');
  resetExam();
  const content = result.exam;
  if (duplicate) {
    content.id = 'copy-' + uid();
    content.title += ' (copy)';
  } else {
    editedExam = exam.id;
    editorRevision = result.metadata.revision;
    const metadata = result.metadata;
    originalCard = metadata;
    [badgeOne.value, badgeTwo.value] = [metadata.badges[0] || '', metadata.badges[1] || ''];
    displayOrder.value = metadata.displayOrder;
    $('save-card').hidden = false;
  }
  json.value = JSON.stringify(content, null, 2);
  categorySelect.value = exam.categoryId;
  examForm.elements.type.value = exam.type;
  $('editor-title').textContent = duplicate ? 'Duplicate examination' : 'Editing ' + exam.title;
  selectTab('tab-editor');
  json.focus();
}

async function refresh() {
  state = await api('admin');
  render();
}

async function openWorkspace() {
  try { await refresh(); }
  finally { authenticated(true); }
}

async function mutate(body) {
  if (!state) throw Error('Sign in first.');
  const editsExam = editedExam && ['saveExam','saveCard'].includes(body.action);
  if (editsExam) {
    const current = state.exams.find(exam => exam.id === editedExam);
    if (current?.revision !== editorRevision || current.displayOrder !== originalCard?.displayOrder ||
      JSON.stringify(current.badges) !== JSON.stringify(originalCard?.badges)) {
      throw Error('This exam or its card details changed. Reopen it before saving.');
    }
  }
  const result = await api('admin', {...body, catalogueRevision: state.revision});
  state = result.catalogue;
  render();
  notify('Changes saved.');
  return result;
}

function download(name, value) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], {type: 'application/json'}));
  const link = element('a');
  link.href = url;
  link.download = name.replace(/[^a-zA-Z0-9_.-]/g, '-');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function validateJSON() {
  clearEditorIssue();
  try {
    if (!json.value.trim()) throw Error('Paste examination JSON or upload a JSON file first.');
    return validateExam(parseJSON(json.value));
  } catch (error) {
    previewOutput.replaceChildren();
    editorIssue(json, error);
  }
}

function preview() {
  const exam = validateJSON();
  const box = element('div', undefined, 'preview-box');
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Examination answer preview');
  box.append(element('strong', `${exam.title} · ${exam.questions.length} questions`),
    element('p', `Marking: +${exam.marking.correct}, ${exam.marking.incorrect} wrong, ${exam.marking.unattempted} skipped`));
  const languages = examLanguages(exam);
  if (languages.length > 1) box.append(element('p', 'Question languages: ' + languages.join(', ')));
  for (const [i, question] of exam.questions.entries()) {
    box.append(element('h3', `${i + 1}. ${question.question}`));
    if (question.passage) box.append(element('p', question.passage));
    if (question.options) {
      for (const option of question.options) {
        const mark = question.correctAnswers.includes(option.id) ? '✓' : '○';
        const explanation = question.optionExplanations?.[option.id];
        box.append(element('p', `${mark} ${option.text}${explanation ? ' — ' + explanation : ''}`));
      }
    } else {
      box.append(element('p', 'Correct value: ' + question.correctValue));
    }
    box.append(element('p', question.explanation, 'muted'));
  }
  previewOutput.replaceChildren(box);
  notify('Valid JSON. Review the answer key before publishing.');
}

async function save(status) {
  if (!state) throw Error('Refresh the catalogue before saving an examination.');
  const exam = validateJSON();
  const categoryId = categorySelect.value;
  if (!categoryId) editorIssue(categorySelect, Error('Choose a category before saving the examination.'));
  const details = readCardDetails();
  const published = state.exams.find(e => e.id === editedExam)?.status === 'published';
  if (status === 'published' && !await confirmAction({
    title: 'Publish examination?', message: 'This version will appear in the public catalogue.', label: 'Publish exam'
  })) return;
  if (status === 'draft' && published && !await confirmAction({
    title: 'Save as a draft?', message: 'Saving this version as a draft removes the examination from the public catalogue.', label: 'Save as draft'
  })) return;
  const result = await mutate({action: 'saveExam', id: editedExam, categoryId, type: examForm.elements.type.value, status, exam, ...details});
  editedExam = result.id;
  editorRevision = result.revision;
  originalCard = state.exams.find(exam => exam.id === editedExam);
  $('save-card').hidden = false;
  $('editor-title').textContent = 'Editing ' + exam.title;
}

function readCardDetails() {
  const badges = [badgeOne.value.trim(), badgeTwo.value.trim()].filter(Boolean);
  if (badges.length === 2 && badges[0].toLowerCase() === badges[1].toLowerCase()) {
    editorIssue(badgeTwo, Error('Use two different badges.'));
  }
  if (!displayOrder.validity.valid) editorIssue(displayOrder, Error('Enter a whole number from −10,000 to 10,000 for display order.'));
  return {badges, displayOrder: displayOrder.valueAsNumber};
}

function requireField(field, valid, message) {
  if (valid) return;
  field.setAttribute('aria-invalid', 'true');
  field.focus();
  throw Error(message);
}

function resetValidatedForm(form) {
  const invalid = form.querySelectorAll('[aria-invalid=true]');
  form.reset();
  for (const field of invalid) field.removeAttribute('aria-invalid');
  if (invalid.length) clearNotice();
}

function onClick(id, work, title) {
  const button = $(id);
  button.addEventListener('click', () => run(work, {source: button, title}));
}

login.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const {username, password} = login.elements;
    requireField(username, username.value.trim(), 'Enter your username.');
    requireField(password, password.value, 'Enter your password.');
    await api('login', {username: username.value, password: password.value});
    login.reset();
    await openWorkspace();
    notify('Signed in.');
  }, {source: event.submitter, title: 'Couldn’t sign in'});
});

onClick('logout', async () => {
  await api('logout', {});
  authenticated(false);
  login.elements.username.focus();
  notify('Signed out.');
});
onClick('refresh', async () => {
  await refresh();
  notify('Catalogue refreshed.');
});
onClick('new-exam', () => {
  resetExam();
  selectTab('tab-editor');
  json.focus();
});
onClick('cancel-category', () => {
  resetCategory();
  categoryForm.elements.name.focus();
});
onClick('backup', async () => {
  if (!state) throw Error('Load the catalogue before exporting a backup.');
  const snapshot = structuredClone(state), exams = [];
  for (const exam of snapshot.exams) {
    const result = await api('admin?id=' + encodeURIComponent(exam.id));
    if (result.metadata.revision !== exam.revision) throw Error('An examination changed during backup. Refresh and retry.');
    exams.push({metadata: exam, exam: result.exam});
  }
  const latest = await api('admin');
  if (latest.revision !== snapshot.revision) throw Error('Catalogue changed during backup. Refresh and retry.');
  download('personal-exam-catalogue-backup.json', {version: 2, exportedAt: new Date().toISOString(), categories: snapshot.categories, exams});
  notify('Catalogue and examination JSON backup exported.');
});

categoryForm.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const {name, parentId, order} = categoryForm.elements;
    requireField(name, name.value.trim(), 'Enter a category name.');
    requireField(order, order.validity.valid, 'Enter a whole number from −10,000 to 10,000 for the sort order.');
    await mutate({action: 'saveCategory', id: editedCategory, name: name.value, parentId: parentId.value, order: order.valueAsNumber});
    resetCategory();
  }, {source: event.submitter, title: 'Couldn’t save the category'});
});
for (const form of [login, categoryForm]) {
  form.addEventListener('input', event => {
    if (!event.target.hasAttribute('aria-invalid')) return;
    event.target.removeAttribute('aria-invalid');
    clearNotice();
  });
}

examForm.addEventListener('submit', event => event.preventDefault());
onClick('preview', preview, 'Couldn’t validate the examination');
onClick('save-draft', () => save('draft'), 'Couldn’t save the draft');
onClick('publish', () => save('published'), 'Couldn’t publish the examination');
onClick('save-card', async () => {
  if (!editedExam) return;
  clearEditorIssue();
  await mutate({action: 'saveCard', id: editedExam, ...readCardDetails()});
  originalCard = state.exams.find(exam => exam.id === editedExam);
}, 'Couldn’t save card details');
for (const control of [badgeOne, badgeTwo, displayOrder]) {
  control.addEventListener('input', () => clearEditorIssue(control));
}
file.addEventListener('change', () => {
  const selection = file.files[0];
  if (!selection) return;
  file.value = '';
  run(async () => {
    if (selection.size > 3_400_000) throw Error('Choose a JSON file smaller than 3.4 MB.');
    json.value = await selection.text();
    previewOutput.replaceChildren();
    clearEditorIssue();
    notify(`Loaded ${selection.name}. Validate before saving.`);
  }, {source: file, title: 'Couldn’t load the JSON file'});
});
json.addEventListener('input', () => {
  previewOutput.replaceChildren();
  clearEditorIssue(json);
});
categorySelect.addEventListener('change', () => clearEditorIssue(categorySelect));
$('exam-search').addEventListener('input', () => { if (state) drawExams(); });
$('status-filter').addEventListener('change', () => { if (state) drawExams(); });

try {
  document.documentElement.dataset.theme = JSON.parse(localStorage.getItem(STORAGE) || '{}').theme === 'dark' ? 'dark' : 'light';
} catch {}
run(async () => {
  let session;
  try {
    session = await api('session');
  } catch (error) {
    authenticated(false);
    throw error;
  }
  if (session.authenticated) await openWorkspace();
  else authenticated(false);
}, {title: 'Couldn’t load administration'});
