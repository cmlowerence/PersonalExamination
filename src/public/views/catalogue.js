import {examCardHTML} from '../../browser/components/exam-card.js';
import {element} from '../../browser/dom.js';
import {examTypes} from '../../domain/exam-types.js';

export function catalogueHTML() {
  return `
    <div class="section-head catalogue-heading"><h2>Public examinations</h2>
      <span class="catalogue-count" role="status">Loading exams…</span></div>
    <div class="catalogue-filters panel">
      <div class="catalogue-tools public-filters">
        <label>Search exams<span class="search-field"><input type="search" placeholder="Search by title or category"></span></label>
        <label>Test type<select class="type-filter"></select></label>
        <label>Sort by<select class="sort-filter"><option value="preferred">Recommended</option><option value="latest">Recently updated</option><option value="title">Title A–Z</option></select></label>
      </div>
      <div class="category-tabs" role="group" aria-label="Category"></div>
      <label class="sub-filter" hidden>Subcategory<select></select></label>
    </div>
    <div class="card-grid"></div>`;
}
export function publicCard(exam, category) {
  return examCardHTML({
    label: examTypes[exam.type] || exam.type, context: category,
    title: exam.title, description: exam.description, questions: exam.questionCount,
    duration: exam.durationMinutes, badges: exam.badges, marking: exam.marking,
    practiceEnabled: exam.practiceEnabled === true,
    actions: `<button type="button" class="primary start-public" data-mode="test">${exam.practiceEnabled === true ? 'Start test' : 'Start exam'}</button>` +
      (exam.practiceEnabled === true ? '<button type="button" class="secondary start-public" data-mode="practice">Start practice</button>' : '')
  });
}

export function emptyCatalogue(title, detail, button) {
  const panel = element('div', undefined, 'panel empty');
  const icon = element('span', undefined, 'empty-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.append(element('i', undefined, 'sheet-icon'));
  panel.append(icon, element('h3', title), element('p', detail), button);
  return panel;
}
