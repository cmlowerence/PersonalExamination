import {confirmAction} from '../browser/components/feedback.js';
import {element} from '../browser/dom.js';
import {downloadJSON} from '../browser/files.js';
import {categoryLabel} from '../domain/catalogue.js';
import {examRow} from './views/workspace.js';

export function mountExamList({list, search, status, catalogue, editor, action, save}) {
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
      return;
    }
    const {exams, categories} = catalogue.state;
    const term = search.value.trim().toLowerCase();
    const found = exams.filter(e => (!status.value || e.status === status.value) && e.title.toLowerCase().includes(term))
      .sort((a,b) => a.displayOrder - b.displayOrder || b.updatedAt.localeCompare(a.updatedAt));

    const rows = found.map(exam => {
      const category = categories.find(c => c.id === exam.categoryId);
      const published = exam.status === 'published';
      return examRow(exam, category ? categoryLabel(categories,category) : 'Uncategorized', [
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
  return render;
}
