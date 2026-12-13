import {formatMarks as fmt, score} from '../../domain/scoring.js';
import {attemptMode, attemptModeLabel, canPractice} from '../../domain/attempts.js';
import {isPublicSnapshot} from '../../domain/catalogue.js';
import {examLanguages} from '../../domain/translations.js';
import {btn, data, esc, heading} from '../../browser/components/html.js';
import {languagePicker} from '../../browser/components/language-picker.js';
import {statCards} from '../../browser/components/stats.js';
import {tabButton} from '../../browser/components/tabs.js';
import {clock, timeText} from '../../browser/format.js';
import {answerReview} from './answer-review.js';
import {printButtons} from './print.js';

export function resultsView(e, a, {tab:resultTab, filter, language:reviewLanguage}) {
  const r = score(e,a);
  const hasMistakes = r.rows.some(row => row.status !== 'correct');
  const reattempt = isPublicSnapshot(e) ? btn('Reattempt full exam','detail',data('exam',e.id),'primary') :
    btn('Reattempt full exam','start',data('exam',e.id) + data('mode',canPractice(e) ? attemptMode(a) : 'test'),'primary');
  const requested = reviewLanguage || a.language || examLanguages(e)[0];
  const totalTime = r.rows.reduce((sum, row) => sum + (row.timeMs ?? 0), 0);
  const timingRows = r.rows.map((row, index) => `<tr><th scope="row">${index+1}</th><td>${esc(row.q.section)}</td><td>${row.status}</td><td>${esc(timeText(row.timeMs))}</td></tr>`).join('');
  return `${heading(a.reason === 'timeout' ? 'Time expired · Test results' : `${attemptModeLabel(a)} results`,e.title,`${new Date(a.startedAt).toLocaleString()} · ${clock(a.finishedAt-a.startedAt)} elapsed`)}
    <div id="result-tabs" class="tab-strip" role="tablist" aria-label="Attempt results">
      ${tabButton('performance-tab','Performance','performance-panel',resultTab)}
      ${tabButton('answers-tab','Answer review','answers-panel',resultTab)}
      ${tabButton('timing-tab','Question timing','timing-panel',resultTab)}
    </div>
    <section id="performance-panel" role="tabpanel" aria-labelledby="performance-tab" tabindex="0" ${resultTab === 'performance-tab' ? '' : 'hidden'}>
      <div class="stats results-stats">
        ${statCards([
          {label:'Final score', value:`${fmt(r.score)} / ${fmt(r.max)}`, hint:`${fmt(100*r.score/r.max)}% of maximum`},
          {label:'Accuracy', value:r.accuracy === null ? '—' : fmt(r.accuracy) + '%', hint:'Correct / attempted'},
          {label:'Marks deducted', value:fmt(r.negative), hint:'Incorrect and skipped deductions', emphasis:'red'}
        ])}
      </div>
      <div class="panel">
        <div class="stackbar" aria-hidden="true"><i style="width:${100*r.correct/r.total}%" class="green"></i><i style="width:${100*r.incorrect/r.total}%" class="red-bg"></i><i style="width:${100*r.skipped/r.total}%" class="gray"></i></div>
        <div class="stats compact"><div><span>Correct</span><strong>${r.correct}</strong></div><div><span>Incorrect</span><strong>${r.incorrect}</strong></div><div><span>Unattempted</span><strong>${r.skipped}</strong></div></div>
        <h2 id="performance">Section-wise performance</h2>
        <div class="table-scroll" tabindex="0" role="region" aria-labelledby="performance">
          <table><thead><tr><th scope="col">Section</th><th scope="col">Correct</th><th scope="col">Wrong</th><th scope="col">Skipped</th><th scope="col">Score</th><th scope="col">Accuracy</th></tr></thead>
          <tbody>${r.sections.map(s => `<tr><td>${esc(s.name)}</td><td>${s.correct}</td><td>${s.incorrect}</td><td>${s.skipped}</td><td>${fmt(s.score)}/${fmt(s.max)}</td><td>${s.accuracy===null?'—':fmt(s.accuracy)+'%'}</td></tr>`).join('')}</tbody></table>
        </div>
        <div class="actions">${btn('Exam details','detail',data('exam',e.id))}${reattempt}
          ${btn('Retry mistakes','retry',data('attempt',a.id)+(hasMistakes?'':' disabled'))}${btn('Mistake notebook','nav',data('page','notebook'))}
          ${btn('Export result','export-result',data('attempt',a.id))}</div>
      </div>
    </section>
    <section id="answers-panel" role="tabpanel" aria-labelledby="answers-tab" tabindex="0" ${resultTab === 'answers-tab' ? '' : 'hidden'}>
      <div class="panel review-tools">
        <h2>Answer key &amp; explanations</h2>
        <div class="form-grid">${languagePicker(e, requested, 'review-language')}
          <label>Filter answers<select id="review-filter">${[['all','All questions'],['incorrect','Incorrect'],['skipped','Unattempted'],['correct','Correct'],['flagged','Marked for review']].map(([v,t]) => `<option value="${v}" ${filter===v?'selected':''}>${t}</option>`).join('')}</select></label></div>
        <div class="actions">${printButtons(e.id,a.id)}</div>
      </div>
      <div id="review-list">${r.rows.map((row,i) => answerReview(row,e,a,i,requested)).join('')}</div>
      <p id="empty-review" class="panel empty" hidden>No questions match this filter.</p>
    </section>
    <section id="timing-panel" class="panel" role="tabpanel" aria-labelledby="timing-tab" tabindex="0" ${resultTab === 'timing-tab' ? '' : 'hidden'}>
      <h2>Question timing</h2>
      <p>Recorded time: <strong>${esc(timeText(r.rows.some(row => row.timeMs !== null) ? totalTime : null))}</strong></p>
      <p class="muted">Time includes revisits while the quiz is visible. A dash means no time was recorded for that question.</p>
      <div class="table-scroll" tabindex="0" role="region" aria-label="Time spent on each question">
        <table><thead><tr><th scope="col">Question</th><th scope="col">Section</th><th scope="col">Result</th><th scope="col">Time spent</th></tr></thead>
          <tbody>${timingRows}</tbody></table>
      </div>
    </section>`;
}
