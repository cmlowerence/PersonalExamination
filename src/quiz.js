import {answered, examLanguages, formatMarks, questionText, validResponse} from './engine.js?v=1.2.0';
import {btn, esc} from './ui.js?v=1.2.0';

export function clock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function timeText(ms) {
  if (ms === null) return '—';
  if (ms < 1000) return '<1 sec';
  const seconds = Math.floor(ms / 1000), minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} sec` : `${seconds} sec`;
}

const displayNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], {type:'language'}) : null;
export const languageName = code => displayNames?.of(code) ?? code;
export const languageAttribute = code => code ? ` lang="${esc(code)}"` : '';

export function languagePicker(exam, value, id) {
  const languages = examLanguages(exam);
  if (languages.length < 2) return '';
  return `<label class="language-picker">Question language<select id="${id}">
    ${languages.map(code => `<option value="${esc(code)}"${code === value ? ' selected' : ''}>${esc(languageName(code))}</option>`).join('')}
  </select></label>`;
}

export function palette(attempt) {
  return attempt.order.map((id, i) => {
    const complete = answered(attempt.answers[id]);
    const visited = attempt.visited.includes(id);
    const marked = attempt.review.includes(id);
    const selected = i === attempt.index;
    return `<button type="button" class="qnum ${complete ? 'answered' : visited ? 'visited' : ''} ${marked ? 'flagged' : ''} ${selected ? 'selected' : ''}"
      data-action="jump" data-index="${i}" aria-label="Question ${i+1}${complete ? ', answered' : ', unanswered'}${marked ? ', marked for review' : ''}" ${selected ? 'aria-current="step"' : ''}>${i+1}</button>`;
  }).join('');
}

export function quizHTML(exam, attempt, status, paletteOpen) {
  const q = exam.questions.find(q => q.id === attempt.order[attempt.index]);
  const value = attempt.answers[q.id];
  const marking = q.marking || exam.marking;
  const count = attempt.order.filter(id => answered(attempt.answers[id])).length;
  const requested = attempt.language || examLanguages(exam)[0];
  const {language, original, translation} = questionText(exam, q, requested);
  const lang = languageAttribute(language);
  const passage = translation?.passage ?? q.passage;
  const timerText = attempt.deadline === null ? 'Time elapsed' : 'Time remaining';
  const now = Date.now();
  const time = attempt.deadline === null ? now - attempt.startedAt : attempt.deadline - now;
  const locked = q.languageLocked ? 'Language question · original wording' :
    (!translation && requested !== (original || examLanguages(exam)[0]) ? 'Translation unavailable · original wording' : '');
  const numeric = `<label for="numeric">Enter ${q.type === 'integer' ? 'an integer' : 'a number'}</label>
    <input id="numeric" aria-describedby="numeric-warning" type="text" inputmode="decimal" maxlength="100" autocomplete="off"
      value="${esc(value || '')}" placeholder="Enter your answer">
    <p id="numeric-warning" class="muted">${answered(value) && !validResponse(q,value) ? 'Invalid numeric answer; it will be marked incorrect if submitted.' : 'Scientific notation is accepted.'}</p>`;
  const choices = q.options ? `<div class="options" role="group" aria-label="Answer options">
    ${attempt.optionOrder[q.id].map((id, index) => {
      const option = q.options.find(o => o.id === id);
      const checked = Array.isArray(value) && value.includes(id);
      return `<label class="option ${checked ? 'chosen' : ''}"><input type="${q.type === 'multi_select' ? 'checkbox' : 'radio'}"
        name="answer" value="${esc(id)}" ${checked ? 'checked' : ''}><span class="letter">${String.fromCharCode(65 + index)}.</span>
        <span class="math" dir="auto"${lang}>${esc(translation?.options[id] ?? option.text)}</span></label>`;
    }).join('')}
    </div>${q.type === 'multi_select' ? '<p class="muted">Select all correct answers. Exact match required.</p>' : ''}` : numeric;
  const marked = attempt.review.includes(q.id);
  return `<div class="quiz-topbar" role="region" aria-label="Exam status">
      <div class="quiz-title"><h1>${esc(exam.title)}</h1><p class="muted" id="answered-count">${count} of ${attempt.order.length} answered</p></div>
      <div class="timer" role="timer" aria-labelledby="timer-label"><small id="timer-label">${timerText}</small><strong id="timer">${clock(time)}</strong></div>
      ${btn('Save & exit','exit')}
    </div>
    <div class="progress" aria-hidden="true"><span id="progress" style="width:${100 * count / attempt.order.length}%"></span></div>
    <div class="exam-layout">
      <section class="panel question">
        <div class="question-top">
          <div><div class="eyebrow">${esc(q.section)}${q.topic ? ' / ' + esc(q.topic) : ''}</div>
          <strong>Question ${attempt.index+1} of ${attempt.order.length}</strong></div>
          <div class="marks"><span><span class="sr-only">Correct marks </span>+${formatMarks(marking.correct)}</span><span><span class="sr-only">Incorrect marks </span>${formatMarks(marking.incorrect)}</span></div>
        </div>
        ${languagePicker(exam, requested, 'quiz-language')}
        ${locked ? `<p class="muted language-note">${locked}</p>` : ''}
        ${passage ? `<div class="passage math" dir="auto"${lang}>${esc(passage)}</div>` : ''}
        <h2 class="math question-text" tabindex="-1" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</h2>
        ${choices}${status}
        <div class="actions question-actions">
          ${btn('Clear response','clear')}
          ${btn(marked ? 'Unmark review' : 'Mark for review','flag',`aria-pressed="${marked}"`)}
        </div>
        <div class="actions exam-controls">
          ${btn('Previous','prev',attempt.index === 0 ? 'disabled' : '')}
          ${btn(attempt.index === attempt.order.length-1 ? 'Submit exam' : 'Save & next',attempt.index === attempt.order.length-1 ? 'submit' : 'next','','primary')}
        </div>
      </section>
      <aside class="panel palette" aria-label="Question navigation">
        <details id="question-navigation" ${paletteOpen ? 'open' : ''}>
          <summary>Question palette</summary>
          <div id="palette" class="palette-grid">${palette(attempt)}</div>
          <div class="legend"><span><i class="green"></i> Answered</span><span><i class="purple"></i> Review</span><span><i class="gray"></i> Unanswered</span></div>
        </details>
        ${btn('Submit examination','submit','','primary wide')}
      </aside>
    </div>`;
}

function safeURL(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function answerReview(row, exam, attempt, index, requested) {
  const {q, answer, status, marks, timeMs} = row;
  const {language, original, translation} = questionText(exam, q, requested);
  const lang = languageAttribute(language);
  const explanationLang = languageAttribute(translation?.explanation ? language : original);
  const additionalLang = languageAttribute(translation?.additionalInfo ? language : original);
  const passage = translation?.passage ?? q.passage;
  const additional = translation?.additionalInfo ?? q.additionalInfo;
  const choices = q.options ? attempt.optionOrder[q.id].map((id, j) => {
    const option = q.options.find(o => o.id === id);
    const correct = q.correctAnswers.includes(id), yours = Array.isArray(answer) && answer.includes(id);
    const translatedExplanation = translation?.optionExplanations?.[id];
    const explanation = translatedExplanation ?? q.optionExplanations?.[id];
    return `<div class="review-option ${correct ? 'right' : yours ? 'wrong' : ''}">
      <div><strong>${String.fromCharCode(65+j)}.</strong> <span class="math" dir="auto"${lang}>${esc(translation?.options[id] ?? option.text)}</span></div>
      <div class="tags">${correct ? '<span class="tag good">Correct answer</span>' : ''}${yours ? '<span class="tag">Your answer</span>' : ''}</div>
      ${explanation ? `<p class="math muted" dir="auto"${languageAttribute(translatedExplanation ? language : original)}>${esc(explanation)}</p>` : ''}
    </div>`;
  }).join('') : `<p>Your answer: <strong>${esc(answered(answer) ? answer : 'Unattempted')}</strong> · Correct answer:
    <strong>${esc(q.correctValue)}</strong>${q.tolerance ? ` (±${esc(q.tolerance)})` : ''}</p>`;
  return `<article class="panel review-card" data-status="${status}" data-flag="${attempt.review.includes(q.id)}">
    <div class="question-top"><div class="eyebrow">Question ${index+1} · ${esc(q.section)}${q.topic ? ' / ' + esc(q.topic) : ''}</div>
      <div class="tags"><span class="tag ${status === 'correct' ? 'good' : status === 'incorrect' ? 'bad' : ''}">${status} · ${formatMarks(marks)} marks</span>
      ${timeMs !== null ? `<span class="tag">${esc(timeText(timeMs))}</span>` : ''}</div></div>
    ${passage ? `<p class="passage math" dir="auto"${lang}>${esc(passage)}</p>` : ''}
    <h3 class="math" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</h3>${choices}
    <div class="explanation"><strong>Explanation</strong><p class="math" dir="auto"${explanationLang}>${esc(translation?.explanation || q.explanation)}</p>
      ${additional ? `<strong>Additional information</strong><p class="math" dir="auto"${additionalLang}>${esc(additional)}</p>` : ''}
      ${q.references?.length ? `<strong>References</strong><ul>${q.references.map(item => {
        const url = safeURL(item);
        return `<li>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(item)}</a>` : esc(item)}</li>`;
      }).join('')}</ul>` : ''}</div>
  </article>`;
}
