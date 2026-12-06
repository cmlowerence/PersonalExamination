import {parseJSON, validateExam} from '../domain/exams.js';
import {uid} from '../domain/attempts.js';
import {notify, confirmAction} from '../browser/components/feedback.js';
import {categoryLabel} from '../domain/catalogue.js';
import {editorValidation} from './forms.js';
import {examPreview} from './views/preview.js';
import {replaceOptions} from './views/workspace.js';

export function mountEditor({root, catalogue, save, onClick, run, selectTab}) {
  const find = selector => root.querySelector(selector);
  const form = find('#exam-form');
  const {categoryId, type, badgeOne, badgeTwo, displayOrder} = form.elements;
  const json = find('#exam-json'), file = find('#exam-file');
  const title = find('#editor-title'), saveCard = find('#save-card'), preview = find('#preview-output');
  const issues = editorValidation(find('#exam-error'), [json, categoryId, badgeOne, badgeTwo, displayOrder]);
  let original;

  function fillCategories() {
    const categories = catalogue.state?.categories ?? [];
    const sorted = [...categories].sort((a,b) => a.order - b.order || a.name.localeCompare(b.name));
    replaceOptions(categoryId, [new Option('Choose category',''), ...sorted.map(c => new Option(categoryLabel(categories,c),c.id))]);
  }

  function reset() {
    original = undefined;
    form.reset();
    issues.clear();
    title.textContent = 'New examination';
    saveCard.hidden = true;
    preview.replaceChildren();
    fillCategories();
  }

  async function open(exam, duplicate = false) {
    const {exam:content, metadata} = await catalogue.getExam(exam.id);
    if (metadata.revision !== exam.revision) throw Error('Exam changed. Refresh and reopen it.');
    reset();
    if (duplicate) {
      content.id = 'copy-' + uid();
      content.title += ' (copy)';
    } else {
      original = metadata;
      [badgeOne.value, badgeTwo.value] = [metadata.badges[0] || '', metadata.badges[1] || ''];
      displayOrder.value = metadata.displayOrder;
      saveCard.hidden = false;
    }
    json.value = JSON.stringify(content, null, 2);
    categoryId.value = exam.categoryId;
    type.value = exam.type;
    title.textContent = duplicate ? 'Duplicate examination' : 'Editing ' + exam.title;
    selectTab('tab-editor');
    json.focus();
  }

  function checkRevision() {
    if (!original) return;
    const current = catalogue.state?.exams.find(exam => exam.id === original.id);
    if (current?.revision !== original.revision || current.displayOrder !== original.displayOrder ||
      JSON.stringify(current.badges) !== JSON.stringify(original.badges)) {
      throw Error('This exam or its card details changed. Reopen it before saving.');
    }
  }

  function validateJSON() {
    issues.clear();
    try {
      if (!json.value.trim()) throw Error('Paste examination JSON or upload a JSON file first.');
      return validateExam(parseJSON(json.value));
    } catch (error) {
      preview.replaceChildren();
      issues.fail(json, error);
    }
  }

  function readCard() {
    const badges = [badgeOne.value.trim(), badgeTwo.value.trim()].filter(Boolean);
    if (badges.length === 2 && badges[0].toLowerCase() === badges[1].toLowerCase()) {
      issues.fail(badgeTwo, Error('Use two different badges.'));
    }
    if (!displayOrder.validity.valid) {
      issues.fail(displayOrder, Error('Enter a whole number from −10,000 to 10,000 for display order.'));
    }
    return {badges, displayOrder:displayOrder.valueAsNumber};
  }

  async function saveExam(status) {
    if (!catalogue.state) throw Error('Refresh the catalogue before saving an examination.');
    const exam = validateJSON();
    if (!categoryId.value) issues.fail(categoryId, Error('Choose a category before saving the examination.'));
    const details = readCard();
    const published = catalogue.state.exams.find(e => e.id === original?.id)?.status === 'published';
    if (status === 'published' && !await confirmAction({
      title:'Publish examination?', message:'This version will appear in the public catalogue.', label:'Publish exam'
    })) return;
    if (status === 'draft' && published && !await confirmAction({
      title:'Save as a draft?', message:'Saving this version as a draft removes the examination from the public catalogue.', label:'Save as draft'
    })) return;
    checkRevision();
    const result = await save({action:'saveExam', id:original?.id ?? null, categoryId:categoryId.value, type:type.value, status, exam, ...details});
    original = catalogue.state.exams.find(e => e.id === result.id);
    saveCard.hidden = false;
    title.textContent = 'Editing ' + exam.title;
  }

  form.addEventListener('submit', event => event.preventDefault());
  onClick('new-exam', () => {
    reset();
    selectTab('tab-editor');
    json.focus();
  });
  onClick('preview', () => {
    preview.replaceChildren(examPreview(validateJSON()));
    notify('Valid JSON. Review the answer key before publishing.');
  }, 'Couldn’t validate the examination');
  onClick('save-draft', () => saveExam('draft'), 'Couldn’t save the draft');
  onClick('publish', () => saveExam('published'), 'Couldn’t publish the examination');
  onClick('save-card', async () => {
    if (!original) return;
    issues.clear();
    const details = readCard();
    checkRevision();
    const id = original.id;
    await save({action:'saveCard', id, ...details});
    original = catalogue.state.exams.find(exam => exam.id === id);
  }, 'Couldn’t save card details');

  for (const control of [badgeOne, badgeTwo, displayOrder]) {
    control.addEventListener('input', () => issues.clear(control));
  }
  file.addEventListener('change', () => {
    const selection = file.files[0];
    if (!selection) return;
    file.value = '';
    run(async () => {
      if (selection.size > 3_400_000) throw Error('Choose a JSON file smaller than 3.4 MB.');
      json.value = await selection.text();
      preview.replaceChildren();
      issues.clear();
      notify(`Loaded ${selection.name}. Validate before saving.`);
    }, {source:file, title:'Couldn’t load the JSON file'});
  });
  json.addEventListener('input', () => {
    preview.replaceChildren();
    issues.clear(json);
  });
  categoryId.addEventListener('change', () => issues.clear(categoryId));

  return {
    open, reset, fillCategories,
    remove(id) { if (original?.id === id) reset(); }
  };
}
