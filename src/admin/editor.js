import {assertDecodableFigures} from '../browser/components/figures.js';
import {mountExamFigures} from './exam-figures.js';
import {ADMIN_REQUEST_LIMIT, bannerLabel, contentKey, jsonBytes, listingKey} from '../domain/admin-records.js';
import {examCardHTML} from '../browser/components/exam-card.js';
import {parseJSON, SCHEMA_VERSION, validateExam} from '../domain/exams.js';
import {uid} from '../domain/attempts.js';
import {notify, confirmAction} from '../browser/components/feedback.js';
import {signedDeduction} from '../browser/components/deduction-field.js';
import {builderQuestions} from './views/builder.js';
import {editorValidation} from './forms.js';
import {examPreview, publicationReview} from './views/preview.js';
import {categoryOptions, replaceOptions} from './views/workspace.js';

export function mountEditor({root, catalogue, save, onClick, run, selectTab, math}) {
  const find = selector => root.querySelector(selector);
  const form = find('#exam-form');
  const {categoryId, type, badgeOne, badgeTwo, displayOrder, practiceEnabled, correctMarks, wrongDeduction, skipDeduction, fallbackTopic, banner} = form.elements;
  const json = find('#exam-json'), file = find('#exam-file');
  const title = find('#editor-title'), saveCard = find('#save-card'), preview = find('#preview-output');
  const saveBanner = find('#save-banner'), discard = find('#discard-draft'), bannerPreview = find('#banner-preview');
  const builder = find('#exam-builder'), order = find('#builder-questions');
  const metadataFields = {
    title:find('#builder-title'),durationMinutes:find('#builder-duration'),
    description:find('#builder-description'),language:find('#builder-language')
  };
  const markingFields = [correctMarks, wrongDeduction, skipDeduction];
  const issues = editorValidation(find('#exam-error'), [json, categoryId, badgeOne, badgeTwo, displayOrder, fallbackTopic, ...markingFields]);
  let original, openedContent;
  let markingEdited = false;
  const figureEditor = mountExamFigures(find('#exam-figures'),{readDraft,writeDraft,run,math});
  const size = find('#exam-size');

  function setSize(exam) {
    size.textContent = exam ? `${(jsonBytes(exam) / 1_000_000).toFixed(2)} MB of exam JSON · 3.5 MB request limit` : '';
  }

  function clearPreview() {
    math.clear(preview);
    preview.replaceChildren();
  }

  function showPreview(exam) {
    math.clear(preview);
    preview.replaceChildren(examPreview(exam,math));
    math.render();
  }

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
    figureEditor.refresh(exam);
    setSize(exam);
  }

  function syncBuilder() {
    try {
      const exam = json.value.trim() ? readDraft() : null;
      drawBuilder(exam);
    } catch {
      order.innerHTML = '<p class="error">Correct the examination JSON to use the builder.</p>';
      figureEditor.refresh();
      setSize();
    }
  }

  function writeDraft(exam) {
    json.value = JSON.stringify(exam,null,2);
    setSize(exam);
    issues.clear();
    clearPreview();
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

  function drawBannerPreview() {
    if (!bannerPreview.open) return;
    let exam;
    try { exam = parseJSON(json.value); } catch {}
    find('#banner-preview-card').innerHTML = examCardHTML({
      label:'Examination',title:typeof exam?.title === 'string' && exam.title ? exam.title : 'Exam title',
      description:typeof exam?.description === 'string' ? exam.description : '',
      questions:Array.isArray(exam?.questions) ? exam.questions.length : 0,
      duration:typeof exam?.durationMinutes === 'number' ? exam.durationMinutes : null,
      actions:'', banner:banner.value.trim()
    });
  }

  function syncButtons() {
    saveCard.hidden = !original;
    saveBanner.hidden = !original;
    discard.hidden = !original?.draft;
  }

  function reset() {
    original = openedContent = undefined;
    form.reset();
    setMarking();
    builder.open = false;
    figureEditor.reset();
    drawBuilder(null);
    issues.clear();
    title.textContent = 'New examination';
    bannerPreview.open = false;
    syncButtons();
    clearPreview();
    fillCategories();
  }

  async function open(exam, duplicate = false) {
    const version = exam.draft ? 'draft' : undefined;
    const {exam:content, metadata} = await catalogue.getExam(exam.id,version);
    if (metadata.revision !== (exam.draft ?? exam).revision) throw Error('Exam changed. Refresh and reopen it.');
    reset();
    if (duplicate) {
      content.id = 'copy-' + uid();
      content.title += ' (copy)';
    } else {
      original = exam;
      openedContent = contentKey(content);
    }
    [badgeOne.value, badgeTwo.value] = [metadata.badges[0] || '', metadata.badges[1] || ''];
    displayOrder.value = metadata.displayOrder;
    practiceEnabled.checked = metadata.practiceEnabled;
    banner.value = exam.banner || '';
    syncButtons();
    json.value = JSON.stringify(content, null, 2);
    setMarking(content.marking);
    drawBuilder(content);
    categoryId.value = metadata.categoryId;
    type.value = metadata.type;
    title.textContent = duplicate ? 'Duplicate examination' : 'Editing ' + content.title;
    selectTab('tab-editor');
    json.focus();
  }

  function checkRevision() {
    if (!original) return;
    const current = catalogue.state?.exams.find(exam => exam.id === original.id);
    if (!current || contentKey(current) !== contentKey(original)) {
      throw Error('This exam changed. Your edits are still in the editor. Copy them before reopening the latest version.');
    }
  }

  function updateOriginal(id) {
    original = catalogue.state.exams.find(e => e.id === id);
    syncButtons();
  }

  function validateJSON() {
    issues.clear();
    const marking = markingEdited ? readMarking() : null;
    try {
      if (!json.value.trim()) throw Error('Paste examination JSON or upload a JSON file first.');
      const raw = parseJSON(json.value);
      const exam = validateExam(marking ? {...raw, marking} : raw);
      if (marking) json.value = JSON.stringify(exam,null,2);
      setSize(exam);
      setMarking(exam.marking);
      return exam;
    } catch (error) {
      clearPreview();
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
    checkRevision();
    const exam = validateJSON();
    if (!categoryId.value) issues.fail(categoryId, Error('Choose a category before saving the examination.'));
    const details = readCard();
    const listing = {categoryId:categoryId.value,type:type.value,...details};
    let id = original?.id ?? null;
    const request = {action:'saveExam',id,status,exam,...listing,...(id ? {} : {banner:bannerLabel(banner.value)})};
    const savedDraft = original?.draft || (original?.status === 'draft' ? original : null);
    const promote = status === 'published' && savedDraft && openedContent === contentKey(exam) &&
      listingKey(listing) === listingKey({...savedDraft,banner:''});
    if (!promote && jsonBytes({...request,catalogueRevision:catalogue.state.revision}) > ADMIN_REQUEST_LIMIT) {
      issues.fail(json,Error('The save request exceeds 3.5 MB. Use smaller question images or split the exam.'));
    }
    await assertDecodableFigures(exam.questions);
    const current = status === 'published' && original?.status === 'published' ? await catalogue.getExam(original.id) : null;
    if (current && current.metadata.revision !== original.revision) throw Error('The public exam changed. Refresh before publishing.');
    if (status === 'published' && !await confirmAction({
      title:'Publish examination?', message:'Publish the proposed version to the public catalogue.',
      detail:publicationReview(current && {exam:current.exam,practiceEnabled:current.metadata.practiceEnabled},{exam,...details},math),
      label:'Publish exam'
    })) return;
    if (promote) await save({action:'status',id,status});
    else {
      const result = await save(request);
      id = result.id;
    }
    updateOriginal(id);
    openedContent = contentKey(exam);
    title.textContent = 'Editing ' + exam.title;
  }

  form.addEventListener('submit', event => event.preventDefault());
  onClick('new-exam', () => {
    reset();
    selectTab('tab-editor');
    json.focus();
  });
  onClick('preview', async () => {
    const exam = validateJSON();
    await assertDecodableFigures(exam.questions);
    showPreview(exam);
    notify('Valid JSON. Review the answer key before publishing.');
  }, 'Couldn’t validate the examination');
  onClick('apply-marking', () => {
    markingEdited = true;
    showPreview(validateJSON());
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
    showPreview(exam);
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
    updateOriginal(id);
  }, 'Couldn’t save card details');
  onClick('save-banner',async () => {
    if (!original) return;
    checkRevision();
    const {id} = original;
    await save({action:'saveBanner',id,banner:bannerLabel(banner.value)});
    updateOriginal(id);
    banner.value = original.banner || '';
    drawBannerPreview();
  },'Couldn’t save the card banner');
  onClick('new-banner', () => { banner.value = 'New'; drawBannerPreview(); banner.focus(); });
  onClick('clear-banner', () => { banner.value = ''; drawBannerPreview(); banner.focus(); });
  banner.addEventListener('input',drawBannerPreview);
  bannerPreview.addEventListener('toggle',drawBannerPreview);
  onClick('discard-draft',async () => {
    checkRevision();
    if (!original?.draft || !await confirmAction({
      title:'Discard working draft?',message:'The working draft and its unsaved changes will be removed.',
      label:'Discard working draft',destructive:true
    })) return;
    const {id} = original;
    await save({action:'discardDraft',id});
    await open(catalogue.state.exams.find(exam => exam.id === id));
  },'Couldn’t discard the working draft');

  for (const control of [badgeOne, badgeTwo, displayOrder, fallbackTopic]) {
    control.addEventListener('input', () => issues.clear(control));
  }
  for (const field of markingFields) field.addEventListener('input', () => {
    markingEdited = true;
    clearPreview();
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
      clearPreview();
      issues.clear();
      notify(`Loaded ${selection.name}. Validate before saving.`);
    }, {source:file, title:'Couldn’t load the JSON file'});
  });
  json.addEventListener('input', () => {
    clearPreview();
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
