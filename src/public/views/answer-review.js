import {figuresHTML} from '../../browser/components/figures.js';
import {answered, formatMarks} from '../../domain/scoring.js';
import {questionText} from '../../domain/translations.js';
import {esc} from '../../browser/components/html.js';
import {languageAttribute} from '../../browser/components/language-picker.js';
import {timeText} from '../../browser/format.js';

function safeURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function answerFeedback(q, answer, attempt, wording) {
  const {language, original, translation} = wording;
  const lang = languageAttribute(language);
  const explanationLang = languageAttribute(translation?.explanation ? language : original);
  const additionalLang = languageAttribute(translation?.additionalInfo ? language : original);
  const additional = translation?.additionalInfo ?? q.additionalInfo;
  const choices = q.options ? attempt.optionOrder[q.id].map((id, j) => {
    const option = q.options.find(o => o.id === id);
    const correct = q.correctAnswers.includes(id), yours = Array.isArray(answer) && answer.includes(id);
    const translatedExplanation = translation?.optionExplanations?.[id];
    const explanation = translatedExplanation ?? q.optionExplanations?.[id];
    return `<div class="review-option ${correct ? 'right' : yours ? 'wrong' : ''}">
      <div class="option-copy"><strong>${String.fromCharCode(65+j)}.</strong> <span class="math" dir="auto"${lang}>${esc(translation?.options[id] ?? option.text)}</span>${figuresHTML(q,'option',wording,id)}</div>
      <div class="tags">${correct ? '<span class="tag good">Correct answer</span>' : ''}${yours ? '<span class="tag">Your answer</span>' : ''}</div>
      ${explanation ? `<p class="math muted" dir="auto"${languageAttribute(translatedExplanation ? language : original)}>${esc(explanation)}</p>` : ''}
    </div>`;
  }).join('') : `<p>Your answer: <strong>${esc(answered(answer) ? answer : 'Unattempted')}</strong> · Correct answer:
    <strong>${esc(q.correctValue)}</strong>${q.tolerance ? ` (±${esc(q.tolerance)})` : ''}</p>`;
  return `${choices}<div class="explanation"><strong>Explanation</strong><p class="math" dir="auto"${explanationLang}>${esc(translation?.explanation || q.explanation)}</p>
    ${figuresHTML(q,'explanation',wording)}
    ${additional ? `<strong>Additional information</strong><p class="math" dir="auto"${additionalLang}>${esc(additional)}</p>` : ''}
    ${q.references?.length ? `<strong>References</strong><ul>${q.references.map(item => {
      const url = safeURL(item);
      return `<li>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(item)}</a>` : esc(item)}</li>`;
    }).join('')}</ul>` : ''}</div>`;
}

export function answerReview(row, exam, attempt, index, requested) {
  const {q, answer, status, marks, timeMs} = row;
  const wording = questionText(exam, q, requested);
  const {language, translation} = wording;
  const lang = languageAttribute(language);
  const passage = translation?.passage ?? q.passage;
  return `<article class="panel review-card" id="review-${esc(q.id)}" tabindex="-1" data-status="${status}" data-flag="${attempt.review.includes(q.id)}">
    <div class="question-top"><div class="eyebrow">Question ${index+1} · ${esc(q.section)}${q.topic ? ' / ' + esc(q.topic) : ''}</div>
      <div class="tags"><span class="tag ${status === 'correct' ? 'good' : status === 'incorrect' ? 'bad' : ''}">${status} · ${formatMarks(marks)} marks</span>
      ${timeMs !== null ? `<span class="tag">${esc(timeText(timeMs))}</span>` : ''}</div></div>
    ${passage ? `<p class="passage math" dir="auto"${lang}>${esc(passage)}</p>` : ''}
    ${figuresHTML(q,'passage',wording)}
    <h3 class="math" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</h3>
    ${figuresHTML(q,'question',wording)}${answerFeedback(q,answer,attempt,wording)}
  </article>`;
}
