import {assertDecodableFigures} from '../browser/components/figures.js';
import {notify} from '../browser/components/feedback.js';
import {parseJSON, validateExam} from '../domain/exams.js';
import {clearValidationOnInput, requireField, resetValidatedForm} from './forms.js';
import {categoryOptions, replaceOptions} from './views/workspace.js';

export function mountDraftImport({form, catalogue, run, onImported}) {
  const {categoryId, type, exams:picker, practiceEnabled} = form.elements;
  const drawer = form.closest('details');
  clearValidationOnInput(form);

  function fillCategories() {
    replaceOptions(categoryId,categoryOptions(catalogue.state?.categories || [],'Choose category'));
  }

  function reset() {
    resetValidatedForm(form);
    drawer.open = false;
    fillCategories();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const files = [...picker.files];
      requireField(categoryId,Boolean(categoryId.value),'Choose the category for the imported drafts.');
      requireField(picker,files.length > 0 && files.length <= 20,'Choose 1–20 JSON files.');
      const [category, examType, enabled] = [categoryId.value, type.value, practiceEnabled.checked];
      const exams = [];
      for (const file of files) {
        try {
          if (file.size > 3_500_000) throw Error('File exceeds 3.5 MB.');
          const exam = validateExam(parseJSON(await file.text()));
          await assertDecodableFigures(exam.questions);
          exams.push(exam);
        } catch (error) {
          requireField(picker,false,`${file.name}: ${error.message}`);
        }
      }
      const body = {action:'importDrafts', categoryId:category, type:examType, practiceEnabled:enabled, exams};
      const bytes = new TextEncoder().encode(JSON.stringify({...body, catalogueRevision:catalogue.state.revision})).length;
      requireField(picker,bytes <= 3_500_000,'This batch exceeds 3.5 MB. Select fewer or smaller files.');
      const {ids} = await catalogue.mutate(body);
      reset();
      onImported(category,ids[0]);
      notify(ids.length === 1 ? '1 examination imported as a draft.' : `${ids.length} examinations imported as drafts.`);
    }, {source:event.submitter, title:'Couldn’t import drafts'});
  });

  return {fillCategories,reset};
}
