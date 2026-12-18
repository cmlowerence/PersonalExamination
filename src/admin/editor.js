import {parseJSON, SCHEMA_VERSION, validateExam} from '../domain/exams.js';
import {uid} from '../domain/attempts.js';
import {notify, confirmAction} from '../browser/components/feedback.js';
import {signedDeduction} from '../browser/components/deduction-field.js';
import {builderQuestions} from './views/builder.js';
import {editorValidation} from './forms.js';
import {examPreview} from './views/preview.js';
import {categoryOptions, replaceOptions} from './views/workspace.js';

export function mountEditor({root, catalogue, save, onClick, run, selectTab}) {
  const find = selector => root.querySelector(selector);
  const form = find('#exam-form');
  const {categoryId, type, badgeOne, badgeTwo, displayOrder, practiceEnabled, correctMarks, wrongDeduction, skipDeduction, fallbackTopic} = form.elements;
  const json = find('#exam-json'), file = find('#exam-file');
  const title = find('#editor-title'), saveCard = find('#save-card'), preview = find('#preview-output');
  const builder = find('#exam-builder'), order = find('#builder-questions');
  const metadataFields = {
    title:find('#builder-title'),durationMinutes:find('#builder-duration'),
    description:find('#builder-description'),language:find('#builder-language')
  };
  const markingFields = [correctMarks, wrongDeduction, skipDeduction];
  const issues = editorValidation(find('#exam-error'), [json, categoryId, badgeOne, badgeTwo, displayOrder, fallbackTopic, ...markingFields]);
  let original;
  let markingEdited = false;

  function readDraft() {
    if (!json.value.trim() && !original) {
      return {schemaVersion:SCHEMA_VERSION,id:'exam-' + uid(),title:'',language:'en',durationMinutes:null,
        marking:readMarking(),shuffleQuestions:false,shuffleOptions:false,questions:[]};
    }
    const exam = parseJSON(json.value);
    if (!Array.isArray(exam?.questions)) throw Error('The exam JSON needs a questions array.');
    return exam;
  }

  function drawBuilder(exam) {
    for (const [key,field] of Object.entries(metadataFields)) field.value = exam?.[key] ?? '';
    order.innerHTML = builderQuestions(exam?.questions ?? []);
  }

  function syncBuilder() {
    try {
      const exam = json.value.trim() ? readDraft() : null;
      drawBuilder(exam);
    } catch {
      order.innerHTML = '<p class="error">Correct the examination JSON to use the builder.</p>';
    }
  }

  function writeDraft(exam) {
    json.value = JSON.stringify(exam,null,2);
    issues.clear();
    preview.replaceChildren();
  }

  for (const [key,field] of Object.entries(metadataFields)) field.addEventListener('input', () => {
    try {
      const exam = readDraft();
      if (key === 'durationMinutes') {
        if (field.validity.badInput) return;
        exam[key] = field.value ? field.valueAsNumber : null;
      } else if (key === 'language' && !field.value.trim()) delete exam[key];
      else exam[key] = field.value;
      writeDraft(exam);
    } catch (error) {
      notify(error.message,{error:true,title:'Couldn’t update the exam'});
    }
  });

  order.addEventListener('click', event => {
    const button = event.target.closest('button[data-index]');
    if (!button) return;
    run(() => {
      const exam = readDraft();
      const index = Number(button.dataset.index);
      const step = Number(button.dataset.move);
      const [item] = exam.questions.splice(index,1);
      if (step) exam.questions.splice(index + step,0,item);
      writeDraft(exam);
      drawBuilder(exam);
      const nextIndex = step ? index + step : Math.min(index,exam.questions.length - 1);
      const next = order.querySelector(step ? `[data-index="${nextIndex}"][data-move="${step}"]:enabled` : `[data-index="${nextIndex}"][data-remove-question]`);
      (next || builder.querySelector('summary')).focus();
    },{source:button});
  });

  function fillCategories() {
    const categories = catalogue.state?.categories ?? [];
    replaceOptions(categoryId,categoryOptions(categories,'Choose category'));
  }

  function setMarking(marking) {
    correctMarks.value = marking?.correct ?? 1;
    wrongDeduction.value = Math.abs(marking?.incorrect ?? 0);
    skipDeduction.value = Math.abs(marking?.unattempted ?? 0);
    markingEdited = false;
  }

  function readMarking() {
    for (const field of markingFields) if (!field.validity.valid) issues.fail(field,Error(field.validationMessage));
    return {
      correct:correctMarks.valueAsNumber,
      incorrect:signedDeduction(wrongDeduction.valueAsNumber),
      unattempted:signedDeduction(skipDeduction.valueAsNumber)
    };
  }

  function syncMarkingFromJSON() {
    try { setMarking(parseJSON(json.value)?.marking); }
    catch { setMarking(); }
  }

  function reset() {
    original = undefined;
    form.reset();
    setMarking();
    builder.open = false;
    drawBuilder(null);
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
      practiceEnabled.checked = metadata.practiceEnabled;
      saveCard.hidden = false;
    }
    json.value = JSON.stringify(content, null, 2);
    setMarking(content.marking);
    drawBuilder(content);
    categoryId.value = exam.categoryId;
    type.value = exam.type;
    title.textContent = duplicate ? 'Duplicate examination' : 'Editing ' + exam.title;
    selectTab('tab-editor');
    json.focus();
  }

  function checkRevision() {
    if (!original) return;
    const current = catalogue.state?.exams.find(exam => exam.id === original.id);
    if (current?.revision !== original.revision || current.status !== original.status ||
      current.displayOrder !== original.displayOrder || current.practiceEnabled !== original.practiceEnabled ||
      JSON.stringify(current.badges) !== JSON.stringify(original.badges)) {
      throw Error('This exam or its card details changed. Reopen it before saving.');
    }
  }

  function validateJSON() {
    issues.clear();
    const marking = markingEdited ? readMarking() : null;
    try {
      if (!json.value.trim()) throw Error('Paste examination JSON or upload a JSON file first.');
      const raw = parseJSON(json.value);
      const exam = validateExam(marking ? {...raw, marking} : raw);
      if (marking) json.value = JSON.stringify(exam,null,2);
      setMarking(exam.marking);
      return exam;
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
    return {badges, displayOrder:displayOrder.valueAsNumber, practiceEnabled:practiceEnabled.checked};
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
  onClick('apply-marking', () => {
    markingEdited = true;
    preview.replaceChildren(examPreview(validateJSON()));
    notify('Default marking applied to the JSON.');
  }, 'Couldn’t apply the marking');
  onClick('fill-topics', () => {
    issues.clear();
    const topic = fallbackTopic.value.trim();
    if (!topic || !fallbackTopic.validity.valid) issues.fail(fallbackTopic,Error('Enter a topic of up to 100 characters.'));
    const exam = validateJSON();
    const missing = exam.questions.filter(q => !q.topic?.trim());
    if (!missing.length) {
      notify('Every question already has a topic.');
      return;
    }
    for (const question of missing) question.topic = topic;
    json.value = JSON.stringify(exam,null,2);
    preview.replaceChildren(examPreview(exam));
    notify(`Topic applied to ${missing.length} ${missing.length === 1 ? 'question' : 'questions'}. Save the exam to keep the changes.`);
  }, 'Couldn’t fill missing topics');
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

  for (const control of [badgeOne, badgeTwo, displayOrder, fallbackTopic]) {
    control.addEventListener('input', () => issues.clear(control));
  }
  for (const field of markingFields) field.addEventListener('input', () => {
    markingEdited = true;
    preview.replaceChildren();
    issues.clear(field);
  });
  file.addEventListener('change', () => {
    const selection = file.files[0];
    if (!selection) return;
    file.value = '';
    run(async () => {
      if (selection.size > 3_400_000) throw Error('Choose a JSON file smaller than 3.4 MB.');
      json.value = await selection.text();
      syncMarkingFromJSON();
      syncBuilder();
      preview.replaceChildren();
      issues.clear();
      notify(`Loaded ${selection.name}. Validate before saving.`);
    }, {source:file, title:'Couldn’t load the JSON file'});
  });
  json.addEventListener('input', () => {
    preview.replaceChildren();
    issues.clear(json);
  });
  json.addEventListener('change', () => { syncMarkingFromJSON(); syncBuilder(); });
  categoryId.addEventListener('change', () => issues.clear(categoryId));

  return {
    open, reset, fillCategories,
    addQuestions(questions) {
      const exam = readDraft();
      if (exam.questions.length + questions.length > 1000) throw Error('An exam can contain up to 1,000 questions.');
      const ids = new Set(exam.questions.map(question => question?.id));
      for (const question of questions) {
        let id = question.id;
        while (ids.has(id)) id = uid();
        ids.add(id);
        exam.questions.push({...structuredClone(question),id});
      }
      writeDraft(exam);
      drawBuilder(exam);
      builder.open = true;
      selectTab('tab-editor');
      metadataFields.title.focus();
    },
    remove(id) { if (original?.id === id) reset(); }
  };
}
