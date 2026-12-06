import {questionText} from './engine.js?v=1.2.0';
import {languageAttribute} from './quiz.js?v=1.2.0';
import {esc} from './ui.js?v=1.2.0';

export function printHTML(exam, {answerKey = false, attempt, language} = {}) {
  const byId = new Map(exam.questions.map(q => [q.id, q]));
  const questions = attempt ? attempt.order.map(id => byId.get(id)) : exam.questions;
  return `<header class="paper-heading"><p>${answerKey ? 'Answer key' : 'Question paper'}</p><h1>${esc(exam.title)}</h1>
    <p>${questions.length} questions · ${exam.durationMinutes === null ? 'Untimed' : esc(exam.durationMinutes) + ' min'}</p></header>
    ${questions.map((q, index) => {
      const {language:shown, original, translation} = questionText(exam, q, language);
      const lang = languageAttribute(shown);
      const passage = translation?.passage ?? q.passage;
      const options = attempt && q.options ? attempt.optionOrder[q.id].map(id => q.options.find(o => o.id === id)) : q.options;
      const answers = options?.map((o, i) => q.correctAnswers.includes(o.id) ? String.fromCharCode(65+i) : null).filter(Boolean);
      return `<section class="paper-question"><p class="paper-section">${esc(q.section)}</p>
        <h2>${index+1}. <span class="math" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</span></h2>
        ${passage ? `<p class="math" dir="auto"${lang}>${esc(passage)}</p>` : ''}
        ${options ? `<ol type="A">${options.map(o => `<li class="math" dir="auto"${lang}>${esc(translation?.options[o.id] ?? o.text)}</li>`).join('')}</ol>` :
          answerKey ? '' : '<p>Answer: ____________________</p>'}
        ${answerKey ? `<p><strong>Correct answer:</strong> ${esc(answers?.join(', ') ?? q.correctValue)}</p>
          <p class="math" dir="auto"${languageAttribute(translation?.explanation ? shown : original)}>${esc(translation?.explanation || q.explanation)}</p>
          ${options?.map((o, i) => {
            const translated = translation?.optionExplanations?.[o.id];
            const explanation = translated ?? q.optionExplanations?.[o.id];
            return explanation ? `<p><strong>${String.fromCharCode(65+i)}.</strong> <span class="math" dir="auto"${languageAttribute(translated ? shown : original)}>${esc(explanation)}</span></p>` : '';
          }).join('') ?? ''}` : ''}
      </section>`;
    }).join('')}`;
}

let closePaper;
export async function printExam(exam, options) {
  closePaper?.();
  const paper = document.createElement('article');
  paper.className = 'print-paper';
  paper.setAttribute('aria-hidden', 'true');
  paper.innerHTML = printHTML(exam, options);
  const originalTitle = document.title;
  function cleanup() {
    window.removeEventListener('afterprint', cleanup);
    try { window.MathJax?.typesetClear?.([paper]); } catch {}
    paper.remove();
    document.body.classList.remove('printing-paper');
    document.title = originalTitle;
    closePaper = null;
  }
  closePaper = cleanup;
  document.body.append(paper);
  try {
    if (window.MathJax?.startup?.promise) {
      await window.MathJax.startup.promise;
      await window.MathJax.typesetPromise([...paper.querySelectorAll('.math')]);
    }
  } catch {
    // Keep the source math text available in the document.
  }
  await document.fonts?.ready;
  if (!paper.isConnected) return;
  document.title = exam.title + (options.answerKey ? ' - Answer key' : ' - Question paper');
  document.body.classList.add('printing-paper');
  window.addEventListener('afterprint', cleanup, {once:true});
  try { window.print(); }
  catch (error) {
    cleanup();
    throw error;
  }
}
