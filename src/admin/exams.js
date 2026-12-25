import {assertDecodableFigures} from '../browser/components/figures.js';
import {confirmAction, notify} from '../browser/components/feedback.js';
import {element} from '../browser/dom.js';
import {quantity} from '../browser/format.js';
import {downloadJSON} from '../browser/files.js';
import {categoryLabel} from '../domain/catalogue.js';
import {publicationReview} from './views/preview.js';
import {categoryOptions, examRow, replaceOptions} from './views/workspace.js';

export function mountExamList({root,list,search,status,categoryFilter,catalogue,editor,action,save,run,math}) {
  const find = selector => root.querySelector(selector);
  const destination = find('#move-category'), move = find('#move-exams');
  const selected = new Set();
  let filtered = [];

  function focus(id) {
    const row = [...list.children].find(node => node.dataset.examId === id);
    (row?.querySelector('button') || search).focus();
  }

  async function togglePublication(exam) {
    const published = exam.status === 'published';
    let detail;
    if (!published) {
      const proposed = await catalogue.getExam(exam.id,exam.draft ? 'draft' : undefined);
      if (proposed.metadata.revision !== (exam.draft ?? exam).revision) throw Error('Exam changed. Refresh before publishing.');
      await assertDecodableFigures(proposed.exam.questions);
      detail = publicationReview(null,{exam:proposed.exam,practiceEnabled:proposed.metadata.practiceEnabled},math);
    }
    if (!await confirmAction({
      title:published ? 'Unpublish exam?' : 'Publish exam?',
      message:published ? `Remove “${exam.title}” from the public catalogue?` : 'Publish the proposed version to the public catalogue.',
      detail,label:published ? 'Unpublish exam' : 'Publish exam'
    })) return;
    await save({action:'status', id:exam.id, status:published ? 'draft' : 'published'});
    focus(exam.id);
  }

  async function download(exam,version) {
    const result = await catalogue.getExam(exam.id,version);
    const title = result.exam.title + (version ? '-draft' : '');
    downloadJSON((title + '.json').replace(/[^a-zA-Z0-9_.-]/g,'-'),result.exam);
  }

  async function remove(exam) {
    if (!await confirmAction({
      title:'Delete exam?', message:`Remove “${exam.title}” and its working draft from the catalogue? Visitors keep their saved copies.`,
      label:'Delete exam', destructive:true
    })) return;
    await save({action:'deleteExam', id:exam.id});
    editor.remove(exam.id);
    focus();
  }

  function syncSelection() {
    move.disabled = !selected.size || !destination.value;
    find('#exam-selection-status').textContent = `${quantity(selected.size,'exam')} selected`;
  }

  function render() {
    const {exams = [],categories = []} = catalogue.state || {};
    replaceOptions(categoryFilter,categoryOptions(categories,'All categories'));
    replaceOptions(destination,categoryOptions(categories,'Choose destination'));
    const available = new Set(exams.map(exam => exam.id));
    for (const id of selected) if (!available.has(id)) selected.delete(id);
    const term = search.value.trim().toLowerCase();
    const labels = new Map(categories.map(category => [category.id,categoryLabel(categories,category)]));
    const included = new Set([categoryFilter.value,...categories.filter(category => category.parentId === categoryFilter.value).map(category => category.id)]);
    filtered = exams.filter(exam => (!status.value || (status.value === 'working' ? exam.draft : exam.status === status.value)) &&
      (!categoryFilter.value || included.has(exam.categoryId) || included.has(exam.draft?.categoryId)) &&
      [exam.title,exam.draft?.title,exam.description,labels.get(exam.categoryId),exam.banner,...exam.badges].join(' ').toLowerCase().includes(term))
      .sort((a,b) => a.displayOrder - b.displayOrder || b.updatedAt.localeCompare(a.updatedAt));

    const rows = filtered.map(exam => {
      const published = exam.status === 'published';
      return examRow(exam,labels.get(exam.categoryId) ?? 'Uncategorized',[
        action('Edit JSON', () => editor.open(exam)),
        action('Duplicate', () => editor.open(exam,true)),
        action('Download JSON', () => download(exam)),
        ...(exam.draft ? [action('Download working draft', () => download(exam,'draft'))] : []),
        action(published ? 'Unpublish' : 'Publish', () => togglePublication(exam),published ? 'secondary' : 'primary'),
        action('Delete', () => remove(exam),'danger')
      ],selected.has(exam.id));
    });
    list.replaceChildren(...(rows.length ? rows : [element('p','No examinations match.','muted')]));
    syncSelection();
  }

  list.addEventListener('change',({target}) => {
    const id = target.dataset.selectExam;
    if (!id) return;
    if (target.checked) selected.add(id);
    else selected.delete(id);
    syncSelection();
  });
  destination.addEventListener('change',syncSelection);
  find('#select-visible-exams').addEventListener('click',() => {
    for (const exam of filtered) selected.add(exam.id);
    for (const box of list.querySelectorAll('[data-select-exam]')) box.checked = true;
    syncSelection();
  });
  find('#clear-selected-exams').addEventListener('click',() => {
    selected.clear();
    for (const box of list.querySelectorAll('[data-select-exam]:checked')) box.checked = false;
    syncSelection();
  });
  move.addEventListener('click',() => run(async () => {
    const categoryId = destination.value;
    const ids = [...selected];
    if (!categoryId || !ids.length) return;
    const affected = catalogue.state.exams.filter(exam => selected.has(exam.id));
    const live = affected.filter(exam => exam.status === 'published' && exam.categoryId !== categoryId).length;
    const pending = affected.filter(exam => exam.draft && exam.draft.categoryId !== categoryId).length;
    const label = destination.selectedOptions[0].text;
    if (!await confirmAction({
      title:'Move selected exams?',
      message:`Move ${quantity(ids.length,'exam')} to “${label}”. ${quantity(live,'public listing')} and ${quantity(pending,'working draft')} will change category.`,
      label:'Move exams'
    })) return;
    await catalogue.mutate({action:'moveExams', ids, categoryId});
    selected.clear();
    render();
    find('#select-visible-exams').focus();
    notify(`Moved ${quantity(ids.length,'exam')}.`);
  },{source:move,title:'Couldn’t move the exams'}));

  search.addEventListener('input',render);
  status.addEventListener('change',render);
  categoryFilter.addEventListener('change',render);
  return {
    render,
    showImported(category,id) {
      search.value = '';
      status.value = 'draft';
      categoryFilter.value = category;
      render();
      focus(id);
    },
    reset() {
      selected.clear();
      search.value = status.value = categoryFilter.value = destination.value = '';
      find('#bulk-exams').open = false;
      render();
    }
  };
}
