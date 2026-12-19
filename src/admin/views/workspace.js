import {cardBannerHTML} from '../../browser/components/exam-card.js';
import {element} from '../../browser/dom.js';
import {statCards} from '../../browser/components/stats.js';
import {categoryLabel} from '../../domain/catalogue.js';

export function actionButton(label, onClick, className = 'secondary') {
  const button = element('button', label, className);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function actions(buttons) {
  const group = element('div', undefined, 'actions');
  group.append(...buttons);
  return group;
}

export function categoryRow(category, label, buttons) {
  const row = element('div', undefined, 'admin-row');
  row.append(element('strong',label), element('p',`Order: ${category.order}`,'muted'), actions(buttons));
  return row;
}

export function examRow(exam, label, buttons, selected) {
  const row = element('article', undefined, 'admin-row admin-exam-card');
  row.insertAdjacentHTML('afterbegin',cardBannerHTML(exam.banner));
  row.dataset.examId = exam.id;
  const details = element('p', undefined, 'admin-row-details');
  details.append(element('span', exam.status.toUpperCase(), 'exam-type'), element('span', `${exam.questionCount} questions · ${label}`));
  if (exam.draft) details.append(element('span','Working draft','exam-badge'));
  for (const badge of exam.badges) details.append(element('span', badge, 'exam-badge'));
  if (exam.practiceEnabled) details.append(element('span', 'Practice available', 'exam-badge practice-badge'));
  details.append(element('span', 'Order ' + exam.displayOrder));
  const name = element('div',undefined,'admin-exam-heading');
  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.checked = selected;
  checkbox.dataset.selectExam = exam.id;
  checkbox.setAttribute('aria-label', `Select exam ${exam.title}`);
  name.append(checkbox,element('h3',exam.title));
  row.append(name, details, actions(buttons));
  return row;
}

export function renderStats(root, exams) {
  const published = exams.filter(exam => exam.status === 'published').length;
  root.innerHTML = statCards([
    {label:'Total exams',value:exams.length},
    {label:'Published',value:published},
    {label:'Drafts',value:exams.length - published}
  ]);
}

export function replaceOptions(select, options) {
  const value = select.value;
  select.replaceChildren(...options);
  if (options.some(option => option.value === value)) select.value = value;
}

export function categoryOptions(categories, placeholder) {
  const sorted = [...categories].sort((a,b) => a.order - b.order || a.name.localeCompare(b.name));
  return [new Option(placeholder,''), ...sorted.map(category => new Option(categoryLabel(categories,category),category.id))];
}
