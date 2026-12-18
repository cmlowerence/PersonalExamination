import {canPractice} from '../../domain/attempts.js';
import {notebookTopics} from '../../domain/notebook.js';
import {studyProgress} from '../../domain/progress.js';
import {formatMarks} from '../../domain/scoring.js';
import {btn, data, esc} from '../../browser/components/html.js';

const percentage = accuracy => accuracy === null ? 'No answers' : `${Number(accuracy.toFixed(1))}%`;
const counts = ({correct,incorrect,skipped}) => `${correct} correct · ${incorrect} incorrect · ${skipped} skipped`;

export function progressContent(db, mode, examId) {
  const {history,coverage} = studyProgress(db,mode,examId);
  if (!history.length) return `<p class="muted">No completed ${mode === 'test' ? 'Test' : 'Practice'} attempts for this selection.</p>`;
  const reviewable = new Map(notebookTopics(db).map(topic => [topic.key,new Set(topic.items.map(item => item.exam.id))]));
  const active = new Map(db.attempts.filter(attempt => attempt.finishedAt === null).map(attempt => [attempt.examId,attempt.id]));
  const rows = coverage.map(topic => {
    const attrs = data('exam',topic.exam.id) + ' ' + data('topic',topic.key);
    const link = reviewable.get(topic.key)?.has(topic.exam.id);
    const ongoing = active.get(topic.exam.id);
    const review = link ? btn('Review mistakes','study-notebook',attrs) : '';
    const drill = link && canPractice(topic.exam) ? ongoing ? btn('Resume attempt','resume',data('attempt',ongoing)) :
      btn('Practice mistakes','study-practice',attrs) : '';
    return `<li class="progress-row"><div><strong>${esc(topic.label)}</strong>
      ${examId ? '' : `<div class="muted">${esc(topic.exam.title)}</div>`}
      <div class="muted">${counts(topic)}</div></div><strong>${percentage(topic.accuracy)}</strong>
      ${review || drill ? `<div class="actions">${review}${drill}</div>` : ''}</li>`;
  }).join('');
  const scores = history.map(item => `<li class="progress-row"><div><strong>${esc(item.exam.title)}</strong>
    <div class="muted">${esc(new Date(item.attempt.finishedAt).toLocaleString())} · ${counts(item)}</div></div>
    <strong>${formatMarks(item.marks)} / ${formatMarks(item.max)}</strong>
    ${btn('View result','review',data('attempt',item.attempt.id))}</li>`).join('');
  return `<h3>Topic accuracy</h3><p class="muted">Accuracy counts correct answers among answered questions. Topics with no answers or lower accuracy appear first.</p>
    <ul class="progress-list">${rows}</ul><h3>Score history</h3><ul class="progress-list">${scores}</ul>`;
}

export function progressPanel(db, {mode,examId}) {
  const option = (value,label,current) =>
    `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
  return `<section class="panel" aria-labelledby="study-progress"><h2 id="study-progress">Study progress</h2>
    <div class="catalogue-tools public-filters">
      <label>Attempt mode<select id="study-mode">${option('test','Test',mode)}${option('practice','Practice',mode)}</select></label>
      <label>Examination<select id="study-exam">${option('','All exams',examId)}${db.exams.map(exam => option(exam.id,exam.title,examId)).join('')}</select></label>
    </div><div id="study-content">${progressContent(db,mode,examId)}</div></section>`;
}
