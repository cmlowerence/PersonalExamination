import {sectionCounts} from './builder.js';
import {element} from '../../browser/dom.js';
import {groupByTopic} from '../../domain/notebook.js';
import {examLanguages} from '../../domain/translations.js';

export function examPreview(exam) {
  const box = element('div', undefined, 'preview-box');
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Examination answer preview');
  box.append(element('strong', `${exam.title} · ${exam.questions.length} questions`),
    element('p', `Marking: +${exam.marking.correct}, ${exam.marking.incorrect} wrong, ${exam.marking.unattempted} skipped`));
  if (exam.description) box.append(element('p',exam.description));
  const sectionCoverage = element('details');
  const sections = element('ul',undefined,'admin-topic-list');
  for (const [section,count] of sectionCounts(exam.questions)) {
    sections.append(element('li',`${section} · ${count} of ${exam.questions.length} (${(100 * count / exam.questions.length).toFixed(1)}%)`));
  }
  sectionCoverage.append(element('summary','Section coverage'),sections);
  box.append(sectionCoverage);
  const coverage = element('details');
  const list = element('ul',undefined,'admin-topic-list');
  const groups = groupByTopic(exam.questions,question => question);
  for (const {label,items} of groups) list.append(element('li',`${label} · ${items.length}`));
  const untagged = exam.questions.filter(q => !q.topic?.trim()).length;
  coverage.append(element('summary','Notebook topic coverage'),list);
  if (untagged) coverage.append(element('p',`Using section names for ${untagged} untagged ${untagged === 1 ? 'question' : 'questions'}.`,'muted'));
  box.append(coverage);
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
  return box;
}
