import {figuresHTML} from '../../browser/components/figures.js';
import {questionText} from '../../domain/translations.js';
import {languageAttribute} from '../../browser/components/language-picker.js';
import {btn, data, esc} from '../../browser/components/html.js';

export function printButtons(examId, attemptId) {
  const attrs = data('exam', examId) + (attemptId ? ' ' + data('attempt', attemptId) : '');
  return btn('Question paper PDF', 'question-paper', attrs) + btn('Answer key PDF', 'answer-key', attrs);
}

export function printHTML(exam, {answerKey = false, attempt, language} = {}) {
  const byId = new Map(exam.questions.map(q => [q.id, q]));
  const questions = attempt ? attempt.order.map(id => byId.get(id)) : exam.questions;
  return `<header class="paper-heading"><p>${answerKey ? 'Answer key' : 'Question paper'}</p><h1>${esc(exam.title)}</h1>
    <p>${questions.length} questions · ${exam.durationMinutes === null ? 'Untimed' : esc(exam.durationMinutes) + ' min'}</p></header>
    ${questions.map((q, index) => {
      const wording = questionText(exam,q,language);
      const {language:shown, original, translation} = wording;
      const lang = languageAttribute(shown);
      const passage = translation?.passage ?? q.passage;
      const options = attempt && q.options ? attempt.optionOrder[q.id].map(id => q.options.find(o => o.id === id)) : q.options;
      const answers = options?.map((o, i) => q.correctAnswers.includes(o.id) ? String.fromCharCode(65+i) : null).filter(Boolean);
      return `<section class="paper-question"><p class="paper-section">${esc(q.section)}</p>
        <h2>${index+1}. <span class="math" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</span></h2>
        ${figuresHTML(q,'question',wording)}
        ${passage ? `<p class="math" dir="auto"${lang}>${esc(passage)}</p>` : ''}
        ${figuresHTML(q,'passage',wording)}
        ${options ? `<ol type="A">${options.map(o => `<li><span class="math" dir="auto"${lang}>${esc(translation?.options[o.id] ?? o.text)}</span>${figuresHTML(q,'option',wording,o.id)}</li>`).join('')}</ol>` :
          answerKey ? '' : '<p>Answer: ____________________</p>'}
        ${answerKey ? `<p><strong>Correct answer:</strong> ${esc(answers?.join(', ') ?? q.correctValue)}</p>
          <p class="math" dir="auto"${languageAttribute(translation?.explanation ? shown : original)}>${esc(translation?.explanation || q.explanation)}</p>
          ${figuresHTML(q,'explanation',wording)}
          ${options?.map((o, i) => {
            const translated = translation?.optionExplanations?.[o.id];
            const explanation = translated ?? q.optionExplanations?.[o.id];
            return explanation ? `<p><strong>${String.fromCharCode(65+i)}.</strong> <span class="math" dir="auto"${languageAttribute(translated ? shown : original)}>${esc(explanation)}</span></p>` : '';
          }).join('') ?? ''}` : ''}
      </section>`;
    }).join('')}`;
}
