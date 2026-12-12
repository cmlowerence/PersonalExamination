import {confirmAction} from '../browser/components/feedback.js';
import {element} from '../browser/dom.js';
import {downloadJSON} from '../browser/files.js';
import {categoryLabel} from '../domain/catalogue.js';
import {categoryOptions, examRow, replaceOptions} from './views/workspace.js';

export function mountExamList({list, search, status, categoryFilter, catalogue, editor, action, save}) {
  function focus(id) {
    const row = [...list.children].find(node => node.dataset.examId === id);
    (row?.querySelector('button') || search).focus();
  }

  async function togglePublication(exam) {
    const published = exam.status === 'published';
    if (!await confirmAction({
      title:published ? 'Unpublish exam?' : 'Publish exam?',
      message:published ? `Remove “${exam.title}” from the public catalogue?` : `Make “${exam.title}” available in the public catalogue?`,
      label:published ? 'Unpublish exam' : 'Publish exam'
    })) return;
    await save({action:'status', id:exam.id, status:published ? 'draft' : 'published'});
    focus(exam.id);
  }

  async function remove(exam) {
    if (!await confirmAction({
      title:'Delete exam?', message:`Remove “${exam.title}” from the server catalogue? Visitors keep any copies they have already saved.`,
      label:'Delete exam', destructive:true
    })) return;
    await save({action:'deleteExam', id:exam.id});
    editor.remove(exam.id);
    focus();
  }

  function render() {
    if (!catalogue.state) {
      list.replaceChildren();
      replaceOptions(categoryFilter,categoryOptions([],'All categories'));
      return;
    }
    const {exams, categories} = catalogue.state;
    replaceOptions(categoryFilter,categoryOptions(categories,'All categories'));
    const term = search.value.trim().toLowerCase();
    const labels = new Map(categories.map(category => [category.id,categoryLabel(categories,category)]));
    const includedCategories = new Set([categoryFilter.value, ...categories.filter(category => category.parentId === categoryFilter.value).map(category => category.id)]);
    const found = exams.filter(e => (!status.value || e.status === status.value) &&
      (!categoryFilter.value || includedCategories.has(e.categoryId)) &&
      [e.title,e.description,labels.get(e.categoryId),...e.badges].join(' ').toLowerCase().includes(term))
      .sort((a,b) => a.displayOrder - b.displayOrder || b.updatedAt.localeCompare(a.updatedAt));

    const rows = found.map(exam => {
      const published = exam.status === 'published';
      return examRow(exam, labels.get(exam.categoryId) ?? 'Uncategorized', [
        action('Edit JSON', () => editor.open(exam)),
        action('Duplicate', () => editor.open(exam,true)),
        action('Download JSON', async () => {
          const result = await catalogue.getExam(exam.id);
          downloadJSON((exam.title + '.json').replace(/[^a-zA-Z0-9_.-]/g, '-'), result.exam);
        }),
        action(published ? 'Unpublish' : 'Publish', () => togglePublication(exam), published ? 'secondary' : 'primary'),
        action('Delete', () => remove(exam), 'danger')
      ]);
    });
    list.replaceChildren(...(rows.length ? rows : [element('p','No examinations match.','muted')]));
  }

  search.addEventListener('input', render);
  status.addEventListener('change', render);
  categoryFilter.addEventListener('change', render);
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
      search.value = status.value = categoryFilter.value = '';
      render();
    }
  };
}
