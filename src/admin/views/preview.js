import {element} from '../../browser/dom.js';
import {examLanguages} from '../../domain/translations.js';

export function examPreview(exam) {
  const box = element('div', undefined, 'preview-box');
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Examination answer preview');
  box.append(element('strong', `${exam.title} · ${exam.questions.length} questions`),
    element('p', `Marking: +${exam.marking.correct}, ${exam.marking.incorrect} wrong, ${exam.marking.unattempted} skipped`));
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
