import {isPublicSnapshot, recentExams} from '../../domain/catalogue.js';
import {attemptModeLabel, canPractice} from '../../domain/attempts.js';
import {formatMarks as fmt, markingRanges, score} from '../../domain/scoring.js';
import {btn, data, esc, heading} from '../../browser/components/html.js';
import {examCardHTML, practiceBadge} from '../../browser/components/exam-card.js';
import {statCards} from '../../browser/components/stats.js';
import {clock} from '../../browser/format.js';
import {progressPanel} from './progress.js';
import {printButtons} from './print.js';

function attemptsFor(db, exam) {
  return db.attempts.filter(a => a.examId === exam.id).sort((a,b) => b.startedAt - a.startedAt);
}

const startPractice = exam => canPractice(exam) ? btn('Start practice','start',data('exam',exam.id) + data('mode','practice')) : '';

function examCard(db, e){
  const published = isPublicSnapshot(e);
  const attempts = attemptsFor(db, e);
  const ongoing = attempts.find(a => a.finishedAt === null);
  const completed = attempts.filter(a => a.finishedAt !== null);
  const result = completed.length ? score(e, completed[0]) : null;
  const history = completed.length + (completed.length === 1 ? ' completed attempt' : ' completed attempts');
  return examCardHTML({
    label: published ? 'Saved public exam' : 'Private exam',
    context: ongoing ? `In progress · ${attemptModeLabel(ongoing)}` : '', title: e.title, description: e.description,
    questions: e.questions.length, duration: e.durationMinutes, marking: markingRanges(e),
    practiceEnabled: canPractice(e),
    history: result ? `${history} · Last score ${fmt(result.score)}/${fmt(result.max)}` : '',
    actions: published && !ongoing ? btn('Start test','detail',data('exam',e.id),'primary') :
      btn(ongoing?'Resume':'Start exam',ongoing?'resume':'start',data(ongoing?'attempt':'exam',ongoing?.id||e.id),'primary')
      + (ongoing ? '' : startPractice(e)) + btn('Details','detail',`${data('exam',e.id)} title="Details"`,'secondary','ⓘ')
  });
}

export function dashboardView(db,filters){
  const completed = db.attempts.filter(a => a.finishedAt !== null).length;
  return `${heading('Study workspace','My dashboard','Your exams, practice sessions and recent results in one place.')}
    <div class="stats dashboard-stats">
      ${statCards([
        {label:'Saved exams', value:db.exams.length},
        {label:'Completed attempts', value:completed, id:'dashboard-completed'},
        {label:'In progress', value:db.attempts.length - completed, id:'dashboard-in-progress'}
      ])}
    </div>
    ${progressPanel(db,filters)}
    <div class="section-head"><h2>Recent examinations</h2>${btn('View library','nav',data('page','library'))}</div>
    <p class="muted" id="recent-status" role="status">Checking publication status…</p>
    <div class="card-grid" id="recent-exams">${recentCards(db, recentExams(db.exams))}</div>
    <div class="actions">${btn('Import an exam','nav',data('page','import'),'primary')}${btn('Generate AI prompt','nav',data('page','prompt'))}</div>`;
}

export function recentCards(db, exams) {
  return exams.length ? exams.map(exam => examCard(db,exam)).join('') :
    '<div class="panel empty"><h3>No recent exams</h3><p>Import an exam to start practicing, or open your library to revisit saved attempts.</p></div>';
}

export function libraryCards(db, exams) {
  return exams.length ? exams.map(exam => examCard(db,exam)).join('') : '<div class="panel empty">No matching exams.</div>';
}

export function libraryView(db) {
  const count = db.exams.length;
  return `${heading('Saved content','Exam library','Local copies and attempt history remain here even if a public exam is unpublished. Check Explore for currently published exams.')}
    <div class="section-head"><input id="search" type="search" placeholder="Search exams…" aria-label="Search exams">
      ${btn('Import exam','nav',data('page','import'),'primary')}</div>
    <div class="section-head"><h2>Saved examinations</h2><span id="library-count" class="catalogue-count" role="status">${count} ${count===1?'exam':'exams'}</span></div>
    <div class="card-grid" id="exam-list">${count ? libraryCards(db,db.exams) :
      '<div class="panel empty"><h3>Your library is empty</h3><p>Import a JSON file or start a public exam to save it here.</p></div>'}</div>`;
}

function historyRow(exam, attempt) {
  const result = attempt.finishedAt === null ? null : score(exam,attempt);
  const summary = result ? `${clock(attempt.finishedAt-attempt.startedAt)} · ${attempt.reason==='timeout'?'Time expired':'Submitted'} · ${attempt.order.length} questions` : 'In progress';
  return `<div class="history"><div><strong>${new Date(attempt.startedAt).toLocaleString()}</strong><div class="muted">${attemptModeLabel(attempt)} · ${summary}</div></div>
    ${result ? `<strong>${fmt(result.score)}/${fmt(result.max)}</strong>${btn('Review','review',data('attempt',attempt.id))}` :
      btn('Resume','resume',data('attempt',attempt.id),'primary')}</div>`;
}

export function detailView(db, exam) {
  const attempts = attemptsFor(db,exam);
  const ongoing = attempts.find(a => a.finishedAt === null);
  const completed = attempts.filter(attempt => attempt.finishedAt !== null).length;
  return `${heading('Exam details',exam.title,exam.description || '')}
    <section class="panel"><div class="stats compact">
      <div><span>Questions</span><strong>${exam.questions.length}</strong></div>
      <div><span>Test duration</span><strong>${exam.durationMinutes === null ? 'Untimed' : exam.durationMinutes + ' min'}</strong></div>
      <div><span>Marking</span><strong>+${fmt(exam.marking.correct)} / ${fmt(exam.marking.incorrect)}</strong></div></div>
      ${canPractice(exam) ? `<p class="muted">${practiceBadge} Practice is untimed and offers feedback after each answer.</p>` : ''}
      <div class="actions">${ongoing ? btn('Resume exam','resume',data('attempt',ongoing.id),'primary') :
        btn('Start test','start',data('exam',exam.id),'primary') + startPractice(exam)}
        ${btn('Export exam JSON','export-exam',data('exam',exam.id))}${printButtons(exam.id)}
        ${btn('Delete exam','delete',data('exam',exam.id),'danger')}</div></section>
    <h2 class="spaced">Attempt history</h2>
    <section class="panel">${attempts.length ? attempts.map(attempt => historyRow(exam,attempt)).join('') :
      '<p class="muted">No attempts yet. Start your first examination.</p>'}</section>
    ${completed>1 ? '<p class="muted">Scores are saved independently for each attempt, including partial revision sessions.</p>' : ''}`;
}
