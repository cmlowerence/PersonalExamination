import {figuresHTML} from '../../browser/components/figures.js';
import {attemptMode, attemptModeLabel} from '../../domain/attempts.js';
import {answered, formatMarks, grade, validResponse} from '../../domain/scoring.js';
import {examLanguages, questionText} from '../../domain/translations.js';
import {btn, esc} from '../../browser/components/html.js';
import {languageAttribute, languageToggle} from '../../browser/components/language-picker.js';
import {clock} from '../../browser/format.js';
import {answerFeedback} from './answer-review.js';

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

export function quizHTML(exam, attempt, status, paletteOpen, checkedQuestion) {
  const q = exam.questions.find(q => q.id === attempt.order[attempt.index]);
  const value = attempt.answers[q.id];
  const marking = q.marking || exam.marking;
  const count = attempt.order.filter(id => answered(attempt.answers[id])).length;
  const languages = examLanguages(exam);
  const requested = attempt.language || languages[0];
  const wording = questionText(exam, q, requested);
  const {language, original, translation} = wording;
  const lang = languageAttribute(language);
  const passage = translation?.passage ?? q.passage;
  const timerText = attempt.deadline === null ? 'Elapsed' : 'Remaining';
  const now = Date.now();
  const time = attempt.deadline === null ? now - attempt.startedAt : attempt.deadline - now;
  const locked = q.languageLocked ? 'Language question · original wording' :
    (!translation && requested !== (original || languages[0]) ? 'Translation unavailable · original wording' : '');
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
        <span class="option-copy"><span class="math" dir="auto"${lang}>${esc(translation?.options[id] ?? option.text)}</span>${figuresHTML(q,'option',wording,id)}</span></label>`;
    }).join('')}
    </div>${q.type === 'multi_select' ? '<p class="muted">Select all correct answers. Exact match required.</p>' : ''}` : numeric;
  const marked = attempt.review.includes(q.id);
  const practice = attemptMode(attempt) === 'practice';
  const checked = practice && q.id === checkedQuestion;
  const result = checked ? grade(q,value,exam.marking) : null;
  const markUnit = Math.abs(result?.marks) === 1 ? 'mark' : 'marks';
  return `<div class="quiz-topbar" role="region" aria-label="Exam status">
      <div class="quiz-title"><h1>${esc(exam.title)}</h1><p class="muted">${attemptModeLabel(attempt)} · <span id="answered-count">${count} of ${attempt.order.length} answered</span></p></div>
      <div class="timer" role="timer" aria-label="Time ${timerText.toLowerCase()}"><small aria-hidden="true">${timerText}</small><strong id="timer">${clock(time)}</strong></div>
      <div class="quiz-tools">${btn('Save & exit','exit','title="Save &amp; exit"','secondary','⇥')}
        ${languageToggle(languages, requested)}</div>
    </div>
    <div class="progress" aria-hidden="true"><span id="progress" style="width:${100 * count / attempt.order.length}%"></span></div>
    <div class="exam-layout">
      <section class="panel question">
        <div class="question-top">
          <div class="eyebrow">${esc(q.section)}${q.topic ? ' / ' + esc(q.topic) : ''}</div>
          <strong>Question ${attempt.index+1} of ${attempt.order.length}</strong>
          <div class="marks"><span><span class="sr-only">Correct marks </span>+${formatMarks(marking.correct)}</span><span><span class="sr-only">Incorrect marks </span>${formatMarks(marking.incorrect)}</span></div>
        </div>
        ${locked ? `<p class="muted language-note">${locked}</p>` : ''}
        ${passage ? `<div class="passage math" dir="auto"${lang}>${esc(passage)}</div>` : ''}
        ${figuresHTML(q,'passage',wording)}
        <h2 class="math question-text" tabindex="-1" dir="auto"${lang}>${esc(translation?.question ?? q.question)}</h2>
        ${figuresHTML(q,'question',wording)}
        ${choices}${status}
        <div class="question-controls">
          <div class="question-tools">
            ${btn('Clear response','clear','title="Clear response"','secondary','↺')}
            ${btn(marked ? 'Unmark review' : 'Mark for review','flag',`aria-pressed="${marked}" title="${marked ? 'Unmark review' : 'Mark for review'}"`,'secondary','⚑')}
            ${practice ? btn('Check answer','check-answer',`title="Check answer" ${validResponse(q,value) ? '' : 'disabled'}`,'secondary','✓') : ''}
          </div>
          <div class="question-tools">
            ${btn('Previous','prev',`title="Previous" ${attempt.index === 0 ? 'disabled' : ''}`,'secondary','‹')}
            ${btn(attempt.index === attempt.order.length-1 ? 'Submit exam' : 'Save & next',attempt.index === attempt.order.length-1 ? 'submit' : 'next','','primary')}
          </div>
        </div>
        ${checked ? `<section class="practice-feedback" tabindex="-1" aria-labelledby="practice-outcome">
          <h3 id="practice-outcome" class="${result.status === 'correct' ? 'good' : 'bad'}">${result.status === 'correct' ? 'Correct' : 'Incorrect'} · ${formatMarks(result.marks)} ${markUnit}</h3>
          ${answerFeedback(q,value,attempt,wording)}
        </section>` : ''}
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
