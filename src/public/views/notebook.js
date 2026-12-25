import {figuresHTML} from '../../browser/components/figures.js';
import {attemptModeLabel, canPractice} from '../../domain/attempts.js';
import {questionText} from '../../domain/translations.js';
import {btn, data, esc, heading, statusError} from '../../browser/components/html.js';
import {languageAttribute} from '../../browser/components/language-picker.js';

const countText = count => `${count} ${count === 1 ? 'question' : 'questions'}`;
const entryStatus = {correct:'Correct', incorrect:'Incorrect', skipped:'Unanswered'};
const options = (items, current) => items.map(([value,label]) =>
  `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`).join('');

function entryHTML({exam,question,attempt,status,flagged}) {
  const wording = questionText(exam,question,attempt.language);
  const {language,translation} = wording;
  return `<li class="notebook-question"><div><p class="math" dir="auto"${languageAttribute(language)}>${esc(translation?.question ?? question.question)}</p>
    ${figuresHTML(question,'question',wording)}
    <div class="tags"><span class="tag">${entryStatus[status]}</span>${flagged ? '<span class="tag">Flagged</span>' : ''}</div></div>
    ${btn('Review answer','review-question',data('attempt',attempt.id) + data('question',question.id))}</li>`;
}

export function notebookList(topics, attempts) {
  const ongoing = new Map(attempts.filter(a => a.finishedAt === null).map(a => [a.examId,a]));
  return topics.map(topic => {
    const sources = new Map();
    for (const entry of topic.items) {
      if (!sources.has(entry.exam.id)) sources.set(entry.exam.id,[]);
      sources.get(entry.exam.id).push(entry);
    }
    const groups = [...sources.values()].map(entries => {
      const {exam} = entries[0];
      const active = ongoing.get(exam.id);
      const button = active ? btn(`Resume ${attemptModeLabel(active).toLowerCase()}`,'resume',data('attempt',active.id)) :
        canPractice(exam) ? btn(`Practice ${countText(entries.length)}`,'practice-topic',data('exam',exam.id) + data('topic',topic.key),'primary') :
          '<span class="muted">Test only</span>';
      return `<article class="notebook-source" aria-label="${esc(exam.title)}">
        <div class="notebook-source-head"><h3>${esc(exam.title)}</h3>${button}</div>
        <details><summary>Review ${countText(entries.length)}</summary><ul>${entries.map(entryHTML).join('')}</ul></details>
      </article>`;
    }).join('');
    return `<section class="panel notebook-topic"><div class="notebook-source-head"><h2>${esc(topic.label)}</h2>
      <span class="catalogue-count">${countText(topic.items.length)}</span></div>${groups}</section>`;
  }).join('') || '<p class="panel empty">No questions match these filters.</p>';
}

export function notebookView(topics, filtered, attempts, filters) {
  const title = heading('Review and practice','Mistake notebook','Review incorrect, unanswered, and flagged questions from your completed attempts.');
  if (!topics.length) return `${title}<section class="panel empty"><h2>No questions to review</h2>
    <p>Missed or flagged questions appear here after you submit an exam.</p><a class="navlink" href="#home">Browse exams</a></section>`;
  const exams = new Map();
  for (const topic of topics) for (const {exam} of topic.items) exams.set(exam.id,exam.title);
  return `${title}<section class="panel" aria-label="Notebook filters">
      <div class="catalogue-tools public-filters">
        <label>Search topics<input id="notebook-term" type="search" value="${esc(filters.term)}"></label>
        <label>Exam<select id="notebook-exam">${options([['','All exams'],...exams],filters.exam)}</select></label>
        <label>Question status<select id="notebook-status">${options([['','All statuses'],['incorrect','Incorrect'],['skipped','Unanswered'],['flagged','Flagged']],filters.status)}</select></label>
      </div>${statusError('')}
    </section><div id="notebook-list">${notebookList(filtered,attempts)}</div>`;
}
