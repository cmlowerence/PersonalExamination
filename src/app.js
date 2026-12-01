import {btn,data,esc,examCardHTML} from './ui.js';
import {mountCatalogue,api,isPublicSnapshot,recentExams} from './catalogue.js';
import {cancelConfirmation,clearNotice,confirmAction,confirmationOpen,notify} from './feedback.js';
import {STORAGE,parseJSON,validateExam,freshDB,validateDB,createAttempt,answered,validResponse,score,finish,expire,formatMarks,makePrompt,uid} from './engine.js';
const $=s=>document.querySelector(s), app=$('#app');
const fmt=formatMarks, date=x=>new Date(x).toLocaleString(), clock=ms=>{let s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,'0')).join(':')};
let raw=null, db=freshDB(), fatal='', activeId=null, reviewId=null, detailId=null, filter='all', page='home', importText='', message='', promptValues={title:'HP Panchayat Secretary',count:100,duration:120,correct:1,incorrect:-0.25,extra:'Follow the verified syllabus; use mixed difficulty and explain alternative options.'};
try{raw=localStorage.getItem(STORAGE);if(raw!==null)db=validateDB(JSON.parse(raw));else{localStorage.setItem(STORAGE,JSON.stringify(db));raw=localStorage.getItem(STORAGE);}}catch(e){fatal=`Local data could not be opened: ${e.message}. Your original data has not been deleted.`;}
function commit(fn){if(fatal)throw Error(fatal);if(localStorage.getItem(STORAGE)!==raw)throw Error('Data changed in another tab. Refresh this page before continuing.');const next=structuredClone(db);fn(next);const s=JSON.stringify(next);localStorage.setItem(STORAGE,s);db=next;raw=s;return true;}
async function guard(fn) {
  try { await fn(); }
  catch (error) {
    message = error.message;
    const inline = $('#error');
    if (inline) {
      inline.textContent = message;
      inline.hidden = false;
    }
    notify(message, {error: true});
  }
}
const getExam=id=>db.exams.find(e=>e.id===id), getAttempt=id=>db.attempts.find(a=>a.id===id), qFor=(e,id)=>e.questions.find(q=>q.id===id);
function setPage(p){cancelConfirmation();clearNotice();page=p;message='';const routeId={exam:activeId,detail:detailId,results:reviewId}[p];location.hash=routeId?`${p}/${routeId}`:p;render();focusPage();}
function go(p){setPage(p);}
function begin(examId,subset=null){const e=getExam(examId);if(!e)throw Error('Exam not found.');const existing=db.attempts.find(a=>a.examId===examId&&a.finishedAt===null);if(existing){if(!subset){openAttempt(existing.id);return;}throw Error('Finish the existing attempt before starting a new one.');}const a=createAttempt(e,{subset});commit(d=>d.attempts.push(a));openAttempt(a.id);}
function openAttempt(id){const a=getAttempt(id);if(!a)throw Error('Attempt not found.');if(a.finishedAt!==null){openReview(id);return;}activeId=id;go('exam');}
function openReview(id){reviewId=id;filter='all';go('results');}
function showExam(id){detailId=id;go('detail');}
function navHTML(){
  const parent = ['exam','detail','results'].includes(page) ? 'library' : page;
  return [['home','Explore'],['dashboard','My dashboard'],['library','My tests'],['import','Import'],['prompt','AI prompt'],['settings','Settings']]
    .map(([route,label]) => `<a class="navlink" href="#${route}" ${parent===route?`aria-current="${page===route?'page':'location'}"`:''}>${label}</a>`).join('');
}
function closeMenu(){
  $('#menu-toggle').setAttribute('aria-expanded','false');
}
$('#menu-toggle').addEventListener('click', e => {
  const toggle = e.currentTarget;
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
document.addEventListener('keydown', e => {
  if(!confirmationOpen() && e.key === 'Escape' && $('#menu-toggle').getAttribute('aria-expanded') === 'true'){
    closeMenu();
    $('#menu-toggle').focus();
  }
});
$('#nav').addEventListener('click', e => {
  if(e.target.closest('a')?.hash === '#'+page){
    closeMenu();
    app.focus();
  }
});
$('#skip').addEventListener('click', e => { e.preventDefault(); app.focus(); });
function focusPage(){
  closeMenu();
  app.focus({preventScroll:true});
  window.scrollTo(0,0);
}
function heading(kicker,title,desc=''){return `<div class="heading"><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>${desc?`<p>${esc(desc)}</p>`:''}</div>`;}
function statusError(){return `<p id="error" class="error" ${message?'':'hidden'}>${esc(message)}</p>`;}
function attemptsFor(e){return db.attempts.filter(a=>a.examId===e.id).sort((a,b)=>b.startedAt-a.startedAt);}
function examCard(e){
  const attempts = attemptsFor(e);
  const ongoing = attempts.find(a => a.finishedAt === null);
  const completed = attempts.filter(a => a.finishedAt !== null);
  const result = completed.length ? score(e, completed[0]) : null;
  const history = completed.length + (completed.length === 1 ? ' completed attempt' : ' completed attempts');
  return examCardHTML({
    label: isPublicSnapshot(e) ? 'Saved public exam' : 'Private exam',
    context: ongoing ? 'In progress' : '', title: e.title, description: e.description,
    questions: e.questions.length, duration: e.durationMinutes,
    history: result ? `${history} · Last score ${fmt(result.score)}/${fmt(result.max)}` : '',
    actions: btn(ongoing?'Resume':'Start exam',ongoing?'resume':'start',data(ongoing?'attempt':'exam',ongoing?.id||e.id),'primary')
      + btn('Details','detail',data('exam',e.id))
  });
}
function dashboard(){
  const completed = db.attempts.filter(a => a.finishedAt !== null).length;
  return `${heading('Study workspace','My dashboard','Your exams, practice sessions and recent results in one place.')}
    <div class="stats dashboard-stats">
      <div class="panel"><span>Saved exams</span><strong>${db.exams.length}</strong></div>
      <div class="panel"><span>Completed attempts</span><strong id="dashboard-completed">${completed}</strong></div>
      <div class="panel"><span>In progress</span><strong id="dashboard-in-progress">${db.attempts.length-completed}</strong></div>
    </div>
    <div class="section-head"><h2>Recent examinations</h2>${btn('View library','nav',data('page','library'))}</div>
    <p class="muted" id="recent-status" role="status">Checking publication status…</p>
    <div class="card-grid" id="recent-exams">${recentCards(recentExams(db.exams))}</div>
    <div class="actions">${btn('Import an exam','nav',data('page','import'),'primary')}${btn('Generate AI prompt','nav',data('page','prompt'))}</div>`;
}
function recentCards(exams){return exams.length?exams.map(examCard).join(''):'<div class="panel empty"><h3>No recent exams</h3><p>Import an exam to start practicing, or open your library to revisit saved attempts.</p></div>';}
async function refreshRecent(){
  const root=$('#recent-exams'), status=$('#recent-status');
  if(!root||!status||page!=='dashboard')return;
  const request=Symbol();root.recentRequest=request;
  const current=()=>root.isConnected&&page==='dashboard'&&root.recentRequest===request;
  // Do not advertise saved public snapshots until a fresh catalogue confirms them.
  root.innerHTML=recentCards(recentExams(db.exams));
  if(!db.exams.some(isPublicSnapshot)){status.textContent='Your recent personal exams.';return;}
  status.textContent='Checking publication status…';
  try{
    const catalogue=await api('catalogue');
    if(!current())return;
    if(!Array.isArray(catalogue.exams))throw Error('Invalid catalogue');
    root.innerHTML=recentCards(recentExams(db.exams,catalogue));
    status.textContent='Showing personal exams and saved copies of currently published versions.';
  }catch{
    if(!current())return;
    status.textContent='Publication status unavailable. Downloaded public exams remain in My tests.';
  }
}
function home(){
  return `<section class="intro" aria-labelledby="intro-title">
    <div class="intro-copy">
      <p class="eyebrow">Free examination portal</p>
      <h1 id="intro-title">Find your next<br><em>examination.</em></h1>
      <p class="intro-summary">Practice with public tests or bring your own. Your answers and results stay in this browser.</p>
      <div class="actions">${btn('My saved exams','nav',data('page','library'),'intro-primary')}${btn('Import an exam','nav',data('page','import'),'intro-secondary')}</div>
    </div>
    <div class="desk-art" aria-hidden="true">
      <div class="desk-grid"></div><div class="back-sheet"></div>
      <div class="answer-sheet"><i class="paper-clip"></i><div class="sheet-heading"></div>
        <div class="answer-row"></div><div class="answer-row"></div><div class="answer-row"></div>
        <div class="sheet-rule"></div><div class="sheet-stamp">✓</div>
      </div>
      <div class="pencil"></div>
    </div>
  </section>
  <section id="public-catalogue" class="catalogue" aria-label="Public examinations"></section>`;
}
async function startPublic(meta, isCurrent) {
  const localId = `public-${meta.id}-${meta.revision}`;
  const out = await api('exam?id='+encodeURIComponent(meta.id)+'&revision='+encodeURIComponent(meta.revision));
  if (!isCurrent()) return;
  if (out.metadata?.id !== meta.id || out.metadata?.revision !== meta.revision) throw Error('Exam version changed. Refresh the catalogue.');
  const exam = validateExam({...out.exam, id: localId});
  if (!getExam(localId)) commit(d => d.exams.push(exam));
  begin(localId);
}
function library(){return `${heading('Saved content','Exam library','Local copies and attempt history remain here even if a public exam is unpublished. Check Explore for currently published exams.')}<div class="section-head"><input id="search" type="search" placeholder="Search exams…" aria-label="Search exams">${btn('Import exam','nav',data('page','import'),'primary')}</div><div class="section-head"><h2>Saved examinations</h2><span id="library-count" class="catalogue-count" role="status">${db.exams.length} ${db.exams.length===1?'exam':'exams'}</span></div><div class="card-grid" id="exam-list">${db.exams.length?db.exams.map(examCard).join(''):'<div class="panel empty"><h3>Your library is empty</h3><p>Import a JSON file or start a public exam to save it here.</p></div>'}</div>`;}
function importer(){return `${heading('JSON feeder','Import an examination','Paste JSON or choose a .json file. Markdown JSON fences are accepted.')}<section class="panel"><div class="actions"><label class="file-btn secondary">Choose JSON file<input id="exam-file" type="file" accept=".json,application/json,.txt"></label>${btn('Load sample','sample')}${btn('Copy AI prompt','nav',data('page','prompt'))}</div><label for="json">Examination JSON</label><textarea class="code" id="json" rows="16" spellcheck="false" placeholder='{"schemaVersion":"1.0", ...}'>${esc(importText)}</textarea>${statusError()}<div id="validation" aria-live="polite"></div><div class="actions">${btn('Validate JSON','validate')}${btn('Import examination','import','','primary')}</div><p class="muted">Duplicate exam IDs are rejected to protect old attempts. Use a new ID for revised examinations. Maximum 1,000 questions per exam and subject to browser storage space.</p></section>`;}
function detail(){const e=getExam(detailId);if(!e)return library();const as=attemptsFor(e), completed=as.filter(a=>a.finishedAt!==null), ongoing=as.find(a=>a.finishedAt===null);return `${heading('Exam details',e.title,e.description||'')}<section class="panel"><div class="stats compact"><div><span>Questions</span><strong>${e.questions.length}</strong></div><div><span>Duration</span><strong>${e.durationMinutes??'Untimed'}${e.durationMinutes===null?'':' min'}</strong></div><div><span>Marking</span><strong>+${fmt(e.marking.correct)} / ${fmt(e.marking.incorrect)}</strong></div></div><div class="actions">${btn(ongoing?'Resume exam':'Start new attempt',ongoing?'resume':'start',data(ongoing?'attempt':'exam',ongoing?.id||e.id),'primary')}${btn('Export exam JSON','export-exam',data('exam',e.id))}${btn('Delete exam','delete',data('exam',e.id),'danger')}</div></section><h2 class="spaced">Attempt history</h2><section class="panel">${as.length?as.map(a=>{const r=a.finishedAt!==null?score(e,a):null;return `<div class="history"><div><strong>${date(a.startedAt)}</strong><div class="muted">${r?`${clock(a.finishedAt-a.startedAt)} · ${a.reason==='timeout'?'Time expired':'Submitted'} · ${a.order.length} questions`:'In progress'}</div></div>${r?`<strong>${fmt(r.score)}/${fmt(r.max)}</strong>${btn('Review','review',data('attempt',a.id))}`:btn('Resume','resume',data('attempt',a.id),'primary')}</div>`;}).join(''):'<p class="muted">No attempts yet. Start your first examination.</p>'}</section>${completed.length>1?'<p class="muted">Scores are saved independently for each attempt, including partial revision sessions.</p>':''}`;}
function palette(e,a){return a.order.map((id,i)=>`<button type="button" class="qnum ${answered(a.answers[id])?'answered':a.visited.includes(id)?'visited':''} ${a.review.includes(id)?'flagged':''} ${i===a.index?'selected':''}" data-action="jump" data-index="${i}" aria-label="Question ${i+1}${answered(a.answers[id])?', answered':''}${a.review.includes(id)?', marked for review':''}" ${i===a.index?'aria-current="step"':''}>${i+1}</button>`).join('');}
function examPage(){const a=getAttempt(activeId);if(!a)return home();if(a.finishedAt!==null){reviewId=a.id;page='results';return results();}const e=getExam(a.examId), q=qFor(e,a.order[a.index]), v=a.answers[q.id], m=q.marking||e.marking, n=a.order.filter(id=>answered(a.answers[id])).length;return `<div class="exam-top"><div><div class="eyebrow">EXAM IN PROGRESS</div><h1>${esc(e.title)}</h1><p class="muted" id="answered-count">${n} of ${a.order.length} answered · Progress is saved locally</p></div><div class="timer"><small>${a.deadline===null?'TIME ELAPSED':'TIME REMAINING'}</small><strong id="timer">${clock(a.deadline===null?Date.now()-a.startedAt:a.deadline-Date.now())}</strong></div></div><div class="progress"><span id="progress" style="width:${100*n/a.order.length}%"></span></div><div class="exam-layout"><section class="panel question"><div class="question-top"><div><div class="eyebrow">${esc(q.section)}${q.topic?' / '+esc(q.topic):''}</div><strong>Question ${a.index+1} of ${a.order.length}</strong></div><div class="marks"><span>+${fmt(m.correct)}</span><span>${fmt(m.incorrect)}</span></div></div>${q.passage?`<div class="passage math">${esc(q.passage)}</div>`:''}<h2 class="math question-text" tabindex="-1">${esc(q.question)}</h2>${q.options?`<div class="options" role="group" aria-label="Answer options">${a.optionOrder[q.id].map((id,i)=>{const o=q.options.find(o=>o.id===id), checked=Array.isArray(v)&&v.includes(id);return `<label class="option ${checked?'chosen':''}"><input type="${q.type==='multi_select'?'checkbox':'radio'}" name="answer" value="${esc(id)}" ${checked?'checked':''}><span class="letter">${String.fromCharCode(65+i)}.</span><span class="math">${esc(o.text)}</span></label>`}).join('')}</div>${q.type==='multi_select'?'<p class="muted">Select all correct answers. Exact match required.</p>':''}`:`<label for="numeric">Enter ${q.type==='integer'?'an integer':'a number'}</label><input id="numeric" aria-describedby="numeric-warning" type="text" inputmode="decimal" maxlength="100" autocomplete="off" value="${esc(v||'')}" placeholder="Enter your answer"><p id="numeric-warning" class="muted">${answered(v)&&!validResponse(q,v)?'Invalid numeric answer; it will be marked incorrect if submitted.':'Scientific notation is accepted.'}</p>`}${statusError()}<div class="actions question-actions">${btn('Clear response','clear')}${btn(a.review.includes(q.id)?'Unmark review':'Mark for review','flag',`aria-pressed="${a.review.includes(q.id)}"`)}</div><div class="actions exam-controls">${btn('Previous','prev',a.index===0?'disabled':'')}${btn('Save & exit','exit')}${btn(a.index===a.order.length-1?'Submit exam':'Save & next',a.index===a.order.length-1?'submit':'next','','primary')}</div></section><aside class="panel palette"><h2>Question palette</h2><div id="palette" class="palette-grid">${palette(e,a)}</div><div class="legend"><span><i class="green"></i> Answered</span><span><i class="purple"></i> Review</span><span><i class="gray"></i> Not answered</span></div>${btn('Submit examination','submit','','primary wide')}</aside></div>`;}
const hrefSafe=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}};
function answerReview(r,a,i){const q=r.q, selected=r.answer;let choices=q.options?a.optionOrder[q.id].map((id,j)=>{const o=q.options.find(o=>o.id===id), correct=q.correctAnswers.includes(id), yours=Array.isArray(selected)&&selected.includes(id);return `<div class="review-option ${correct?'right':yours?'wrong':''}"><div><strong>${String.fromCharCode(65+j)}.</strong> <span class="math">${esc(o.text)}</span></div><div class="tags">${correct?'<span class="tag good">Correct answer</span>':''}${yours?'<span class="tag">Your answer</span>':''}</div>${q.optionExplanations?.[id]?`<p class="math muted">${esc(q.optionExplanations[id])}</p>`:''}</div>`}).join(''):`<p>Your answer: <strong>${esc(answered(selected)?selected:'Unattempted')}</strong> · Correct answer: <strong>${esc(q.correctValue)}</strong>${q.tolerance?` (±${esc(q.tolerance)})`:''}</p>`;return `<article class="panel review-card" data-status="${r.status}" data-flag="${a.review.includes(q.id)}"><div class="question-top"><div class="eyebrow">QUESTION ${i+1} · ${esc(q.section)}${q.topic?' / '+esc(q.topic):''}</div><span class="tag ${r.status==='correct'?'good':r.status==='incorrect'?'bad':''}">${r.status} · ${fmt(r.marks)} marks</span></div>${q.passage?`<p class="passage math">${esc(q.passage)}</p>`:''}<h3 class="math">${esc(q.question)}</h3>${choices}<div class="explanation"><strong>Explanation</strong><p class="math">${esc(q.explanation)}</p>${q.additionalInfo?`<strong>Additional information</strong><p class="math">${esc(q.additionalInfo)}</p>`:''}${q.references?.length?`<strong>References (provided by feeder)</strong><ul>${q.references.map(s=>{const u=hrefSafe(s);return `<li>${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`:esc(s)}</li>`;}).join('')}</ul>`:''}</div></article>`;}
function results(){const a=getAttempt(reviewId);if(!a||a.finishedAt===null)return home();const e=getExam(a.examId), r=score(e,a), wrong=r.rows.filter(x=>x.status!=='correct').map(x=>x.q.id);return `${heading(a.reason==='timeout'?'Time expired · Results':'Attempt complete · Results',e.title,`${date(a.startedAt)} · ${clock(a.finishedAt-a.startedAt)} elapsed`)}<div class="stats results-stats"><div class="panel"><span>Final score</span><strong>${fmt(r.score)} / ${fmt(r.max)}</strong><small>${fmt(100*r.score/r.max)}% of maximum</small></div><div class="panel"><span>Accuracy</span><strong>${r.accuracy===null?'—':fmt(r.accuracy)+'%'}</strong><small>Correct / attempted</small></div><div class="panel"><span>Marks deducted</span><strong class="red">${fmt(r.negative)}</strong><small>Incorrect and skipped deductions</small></div></div><div class="panel"><div class="stackbar"><i style="width:${100*r.correct/r.total}%" class="green"></i><i style="width:${100*r.incorrect/r.total}%" class="red-bg"></i><i style="width:${100*r.skipped/r.total}%" class="gray"></i></div><div class="stats compact"><div><span>Correct</span><strong>${r.correct}</strong></div><div><span>Incorrect</span><strong>${r.incorrect}</strong></div><div><span>Unattempted</span><strong>${r.skipped}</strong></div></div><h2 id="performance">Section-wise performance</h2><div class="table-scroll" tabindex="0" role="region" aria-labelledby="performance"><table><thead><tr><th>Section</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Score</th><th>Accuracy</th></tr></thead><tbody>${r.sections.map(s=>`<tr><td>${esc(s.name)}</td><td>${s.correct}</td><td>${s.incorrect}</td><td>${s.skipped}</td><td>${fmt(s.score)}/${fmt(s.max)}</td><td>${s.accuracy===null?'—':fmt(s.accuracy)+'%'}</td></tr>`).join('')}</tbody></table></div><div class="actions">${btn('Exam details','detail',data('exam',e.id))}${btn('Reattempt full exam','start',data('exam',e.id),'primary')}${btn('Retry mistakes','retry',data('attempt',a.id)+(wrong.length?'':' disabled'))}${btn('Export result','export-result',data('attempt',a.id))}</div></div><div class="section-head spaced"><h2>Answer key & explanations</h2><select id="review-filter" aria-label="Filter answers">${[['all','All questions'],['incorrect','Incorrect'],['skipped','Unattempted'],['correct','Correct'],['flagged','Marked for review']].map(([v,t])=>`<option value="${v}" ${filter===v?'selected':''}>${t}</option>`).join('')}</select></div><div id="review-list">${r.rows.map((x,i)=>answerReview(x,a,i)).join('')}</div><p id="empty-review" class="panel empty" hidden>No questions match this filter.</p>`;}
function promptPage(){return `${heading('AI feeder','Generate an AI prompt','Copy a compatible prompt into ChatGPT or another AI, then import its JSON response.')}<section class="panel"><form id="prompt-form" novalidate><label>Exam title<input name="title" required value="${esc(promptValues.title)}"></label><div class="form-grid"><label>Question count<input name="count" type="number" min="1" max="1000" required value="${promptValues.count}"></label><label>Duration (minutes; blank = untimed)<input name="duration" type="number" min="0.01" max="1440" step="any" value="${promptValues.duration??''}"></label><label>Correct marks<input name="correct" type="number" min="0.000001" max="100000" step="any" required value="${promptValues.correct}"></label><label>Incorrect marks (negative or zero)<input name="incorrect" type="number" min="-100000" max="0" step="any" required value="${promptValues.incorrect}"></label></div><label>Instructions<textarea name="extra" rows="3">${esc(promptValues.extra)}</textarea></label><button class="primary" type="submit">Generate prompt</button></form><label for="prompt-output">Generated prompt</label><textarea id="prompt-output" class="code" rows="14" readonly>${esc(makePrompt(promptValues))}</textarea><div class="actions">${btn('Copy prompt','copy-prompt','','primary')}${btn('Download JSON schema','schema')}</div><p class="muted">For long exams, ask the AI to generate a complete .json file rather than pasting truncated content. Verify the syllabus and answer key independently.</p></section>`;}
function settings(){return `${heading('Local preferences','Settings & backup','Your exams and attempts are stored in this browser, not on a server.')}<section class="panel"><h2>Appearance</h2>${btn(db.theme==='dark'?'Use light theme':'Use dark theme','theme')}<hr><h2>Backup & restore</h2><p>Export a backup regularly. Clearing site data or changing devices may remove access to your exams. Importing a backup replaces the entire local library.</p><div class="actions">${btn('Export full backup','backup','','primary')}<label class="file-btn secondary">Restore backup<input id="backup-file" type="file" accept=".json,application/json"></label></div><hr><h2>Offline installation</h2><p>On Chrome or Edge, use the browser menu to install this app. On Android, use Add to Home screen. Installation depends on browser support and HTTPS or localhost.</p><p class="muted">For exam integrity, answer keys are hidden in the normal exam interface, not encrypted. This is a private practice tool, not a proctored exam system.</p>${statusError()}</section>`;}
let mathGeneration=0, mathQueue=Promise.resolve();
function typeset(){const gen=++mathGeneration;mathQueue=mathQueue.catch(()=>{}).then(async()=>{if(gen!==mathGeneration)return;const mj=window.MathJax;if(!mj?.startup?.promise)return;await mj.startup.promise;if(gen!==mathGeneration)return;await mj.typesetPromise([...app.querySelectorAll('.math')]);}).catch(e=>console.warn('Math rendering:',e.message));}
let renderedNav;
function render(){
  document.documentElement.dataset.theme = db.theme;
  const links = navHTML();
  if (renderedNav !== links) {
    $('#nav').innerHTML = links;
    renderedNav = links;
  }
  if (fatal) {
    delete document.documentElement.dataset.view;
    app.innerHTML = `${heading('Storage problem','Cannot open local data',fatal)}<section class="panel">${btn('Download original stored data','raw-backup')}${btn('Reset local storage','reset','','danger')}<p>Reset permanently removes local data. Export first if possible.</p></section>`;
    return;
  }
  try { window.MathJax?.typesetClear?.([app]); } catch {}
  const view = {home,dashboard,library,import:importer,detail,exam:examPage,results,prompt:promptPage,settings};
  app.innerHTML = (view[page] || home)();
  document.documentElement.dataset.view = page;
  const title = page === 'home' ? 'Explore' : app.querySelector('h1')?.textContent;
  document.title = title ? title + ' · Personal Exam' : 'Personal Exam';
  if (page === 'results') applyFilter();
  if (page === 'home') mountCatalogue($('#public-catalogue'), startPublic, error => {
    notify(error.message, {error: true, title: 'Couldn’t start the exam'});
  });
  if (page === 'dashboard') refreshRecent();
  typeset();
}
function applyFilter(){let visible=0;for(const el of app.querySelectorAll('.review-card')){el.hidden=!(filter==='all'||(filter==='flagged'?el.dataset.flag==='true':el.dataset.status===filter));if(!el.hidden)visible++;}const empty=$('#empty-review');if(empty)empty.hidden=visible>0;}
function saveAnswer(v,{rerender=false}={}){const a=getAttempt(activeId);if(!a||a.finishedAt!==null)return;if(a.deadline!==null&&Date.now()>=a.deadline){tick();return;}const qid=a.order[a.index];commit(d=>{const x=d.attempts.find(y=>y.id===a.id);if(answered(v))x.answers[qid]=v;else delete x.answers[qid];});if(rerender)render();else{const x=getAttempt(activeId),e=getExam(x.examId),n=x.order.filter(id=>answered(x.answers[id])).length;$('#answered-count').textContent=`${n} of ${x.order.length} answered · Progress is saved locally`;$('#progress').style.width=`${100*n/x.order.length}%`;$('#palette').innerHTML=palette(e,x);const warning=$('#numeric-warning');if(warning)warning.textContent=answered(v)&&!validResponse(qFor(e,qid),v)?'Invalid numeric answer; it will be marked incorrect if submitted.':'Scientific notation is accepted.';}}
function download(name,obj){const blob=new Blob([typeof obj==='string'?obj:JSON.stringify(obj,null,2)],{type:'application/json'}), url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function sample(source) {
  const response = await fetch('examples/sample-exam.json');
  if (!response.ok) throw Error('Could not load the sample exam.');
  const text = await response.text();
  if (!source.isConnected) return;
  importText = text;
  go('import');
  notify('Sample loaded. Validate or import it.');
}

let timerError;
function tick() {
  if (fatal) return;
  const now = Date.now();
  try {
    const expired = db.attempts.filter(a => a.finishedAt === null && a.deadline !== null && now >= a.deadline);
    if (expired.length) {
      commit(d => expire(d, now));
      const attempt = getAttempt(activeId);
      if (page === 'exam' && attempt?.finishedAt != null) {
        openReview(attempt.id);
        notify('Time expired. Exam submitted.');
      } else if (page === 'library') {
        renderLibrary($('#search').value);
      } else if (page === 'dashboard') {
        const completed = db.attempts.filter(a => a.finishedAt !== null).length;
        $('#dashboard-completed').textContent = completed;
        $('#dashboard-in-progress').textContent = db.attempts.length - completed;
        refreshRecent();
      } else if (page === 'detail' && expired.some(a => a.examId === detailId) && !confirmationOpen()) {
        render();
      }
    }
    if (page === 'exam') {
      const a = getAttempt(activeId), timer = $('#timer');
      if (timer && a) timer.textContent = clock(a.deadline === null ? now - a.startedAt : a.deadline - now);
    }
    timerError = null;
  } catch (error) {
    if (timerError !== error.message) notify(error.message, {error: true});
    timerError = error.message;
  }
}

async function submit() {
  const attempt = getAttempt(activeId);
  if (!attempt || attempt.finishedAt !== null) return;
  if (attempt.deadline !== null && Date.now() >= attempt.deadline) {
    tick();
    return;
  }
  const skipped = attempt.order.filter(id => !answered(attempt.answers[id])).length;
  const unanswered = skipped === 1 ? '1 question is unanswered.' : `${skipped} questions are unanswered.`;
  if (!await confirmAction({title: 'Submit examination?', message: `${unanswered} Submission finalizes this attempt.`, label: 'Submit exam'})) return;
  if (page !== 'exam' || activeId !== attempt.id || getAttempt(attempt.id)?.finishedAt !== null) return;
  commit(d => finish(d.attempts.find(a => a.id === attempt.id)));
  openReview(attempt.id);
  if (getAttempt(attempt.id).reason === 'timeout') notify('Time expired. Exam submitted.');
}
function navigateQuestion(i){const a=getAttempt(activeId);if(!a||a.finishedAt!==null)return;if(a.deadline!==null&&Date.now()>=a.deadline){tick();return;}if(i<0||i>=a.order.length)return;commit(d=>{const x=d.attempts.find(y=>y.id===a.id);x.index=i;if(!x.visited.includes(x.order[i]))x.visited.push(x.order[i]);});render();$('.question-text')?.focus();}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action, exam, attempt, index, page: targetPage} = button.dataset;
  guard(async () => {
    switch (action) {
      case 'nav': go(targetPage); break;
      case 'detail': showExam(exam); break;
      case 'start': begin(exam); break;
      case 'resume': openAttempt(attempt); break;
      case 'review': openReview(attempt); break;
      case 'sample': await sample(button); break;
      case 'validate':
      case 'import': {
        importText = $('#json').value;
        $('#validation').textContent = '';
        if (!importText.trim()) throw Error('Paste examination JSON or choose a file first.');
        const entry = validateExam(parseJSON(importText));
        if (action === 'validate') {
          clearImportFeedback();
          $('#validation').textContent = `Valid: ${entry.title} · ${entry.questions.length} questions`;
          notify('The examination JSON is valid.');
          break;
        }
        if (getExam(entry.id)) throw Error('An examination with this ID already exists. Change the exam ID or use the existing exam.');
        commit(d => d.exams.push(entry));
        importText = '';
        showExam(entry.id);
        notify('Exam imported successfully.');
        break;
      }
      case 'jump': navigateQuestion(Number(index)); break;
      case 'prev': navigateQuestion(getAttempt(activeId).index - 1); break;
      case 'next': navigateQuestion(getAttempt(activeId).index + 1); break;
      case 'clear':
        saveAnswer(null, {rerender: true});
        app.querySelector('[data-action=clear]')?.focus();
        break;
      case 'flag': {
        const current = getAttempt(activeId);
        if (current.deadline !== null && Date.now() >= current.deadline) {
          tick();
          break;
        }
        const id = current.order[current.index];
        commit(d => {
          const a = d.attempts.find(entry => entry.id === current.id);
          a.review = a.review.includes(id) ? a.review.filter(question => question !== id) : [...a.review, id];
        });
        render();
        app.querySelector('[data-action=flag]')?.focus();
        break;
      }
      case 'exit': showExam(getAttempt(activeId).examId); break;
      case 'submit': await submit(); break;
      case 'retry': {
        const a = getAttempt(attempt), e = getExam(a.examId);
        begin(e.id, score(e,a).rows.filter(row => row.status !== 'correct').map(row => row.q.id));
        break;
      }
      case 'export-exam': download(`${exam}.json`, getExam(exam)); break;
      case 'export-result': {
        const a = getAttempt(attempt), e = getExam(a.examId);
        download(`${e.id}-result-${a.id}.json`, {examId:e.id, title:e.title, attempt:a, result:score(e,a)});
        break;
      }
      case 'delete':
        if (await confirmAction({
          title: 'Delete this exam?', message: 'The exam and all its attempts will be permanently deleted.',
          label: 'Delete exam', destructive: true
        })) {
          commit(d => {
            d.exams = d.exams.filter(e => e.id !== exam);
            d.attempts = d.attempts.filter(a => a.examId !== exam);
          });
          go('library');
          notify('Exam deleted.');
        }
        break;
      case 'theme':
        commit(d => d.theme = d.theme === 'dark' ? 'light' : 'dark');
        render();
        app.querySelector('[data-action=theme]')?.focus();
        break;
      case 'backup': download(`personal-exam-backup-${new Date().toISOString().slice(0,10)}.json`, db); break;
      case 'raw-backup': download('personal-exam-recovery.json',raw ?? ''); break;
      case 'reset':
        if (await confirmAction({
          title: 'Reset local storage?', message: 'All local exams, attempts and preferences will be permanently deleted.',
          label: 'Reset storage', destructive: true
        })) {
          localStorage.removeItem(STORAGE);
          location.reload();
        }
        break;
      case 'copy-prompt': {
        const output = $('#prompt-output');
        try {
          await navigator.clipboard.writeText(output.value);
          notify('Prompt copied.');
        } catch {
          output.select();
          notify('Select and copy the prompt manually.');
        }
        break;
      }
      case 'schema': {
        const link = document.createElement('a');
        link.href = link.download = 'exam.schema.json';
        link.click();
        break;
      }
    }
  });
});

function clearImportFeedback() {
  message = '';
  $('#validation').textContent = '';
  $('#error').hidden = true;
  clearNotice();
}

let fileRequest;
document.addEventListener('change', event => {
  const input = event.target;
  if (input.name === 'answer' && page === 'exam') {
    guard(() => {
      const values = [...app.querySelectorAll('input[name="answer"]:checked')].map(option => option.value);
      saveAnswer(values);
      for (const option of app.querySelectorAll('.option')) option.classList.toggle('chosen', option.querySelector('input').checked);
    });
  }
  if (input.id === 'review-filter') {
    filter = input.value;
    applyFilter();
  }
  if (input.id !== 'exam-file' && input.id !== 'backup-file') return;
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  const request = fileRequest = Symbol();
  guard(async () => {
    if (file.size > 10_000_000) throw Error('File exceeds 10 MB.');
    const text = await file.text();
    if (!input.isConnected || request !== fileRequest) return;
    if (input.id === 'exam-file') {
      importText = $('#json').value = text;
      clearImportFeedback();
      notify('File loaded. Validate or import it.');
      return;
    }
    const next = validateDB(parseJSON(text));
    if (await confirmAction({
      title: 'Restore this backup?', message: 'This replaces all locally saved exams and attempts with the backup.',
      label: 'Restore backup', destructive: true
    })) {
      commit(d => {
        Object.assign(d, next);
        expire(d);
      });
      go('home');
      notify('Backup restored.');
    }
  });
});

function renderLibrary(value) {
  const term = value.toLowerCase().trim();
  const found = db.exams.filter(e => (e.title + ' ' + (e.description || '')).toLowerCase().includes(term));
  $('#library-count').textContent = found.length + (found.length === 1 ? ' exam' : ' exams');
  $('#exam-list').innerHTML = found.length ? found.map(examCard).join('') : '<div class="panel empty">No matching exams.</div>';
}

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'numeric' && page === 'exam') guard(() => saveAnswer(target.value));
  if (target.id === 'json') {
    importText = target.value;
    clearImportFeedback();
  }
  if (target.id === 'search') renderLibrary(target.value);
  if (target.form?.id === 'prompt-form' && target.hasAttribute('aria-invalid')) {
    target.removeAttribute('aria-invalid');
    clearNotice();
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'prompt-form') return;
  event.preventDefault();
  guard(() => {
    const invalid = [...form.elements].find(field => !field.validity.valid || (field.name === 'title' && !field.value.trim()));
    if (invalid) {
      invalid.setAttribute('aria-invalid', 'true');
      invalid.focus();
      const label = invalid.labels[0].textContent.trim();
      throw Error(`${label}: ${invalid.validationMessage || 'Enter an examination title.'}`);
    }
    const {title, count, duration, correct, incorrect, extra} = form.elements;
    promptValues = {
      title: title.value.trim(), count: count.valueAsNumber,
      duration: duration.value === '' ? null : duration.valueAsNumber,
      correct: correct.valueAsNumber, incorrect: incorrect.valueAsNumber, extra: extra.value
    };
    $('#prompt-output').value = makePrompt(promptValues);
    notify('Prompt generated.');
  });
});
function restoreRoute(){const [p,id]=location.hash.slice(1).split('/');if(['home','dashboard','library','import','prompt','settings'].includes(p)){page=p;}else if(p==='exam'&&getAttempt(id)){const a=getAttempt(id);if(a.finishedAt!==null){reviewId=id;filter='all';page='results';history.replaceState(null,'',`#results/${id}`);}else{activeId=id;page='exam';}}else if(p==='detail'&&getExam(id)){detailId=id;page='detail';}else if(p==='results'&&getAttempt(id)?.finishedAt!=null){reviewId=id;filter='all';page='results';}else{page='home';}render();}
window.addEventListener('hashchange',()=>{const [p,id]=location.hash.slice(1).split('/');if(p===page&&(!id||id==={exam:activeId,detail:detailId,results:reviewId}[p]))return;cancelConfirmation();clearNotice();message='';restoreRoute();focusPage();});
window.addEventListener('storage',ev=>{if(ev.key!==STORAGE&&ev.key!==null)return;try{const current=localStorage.getItem(STORAGE);db=current?validateDB(JSON.parse(current)):freshDB();raw=current;fatal='';cancelConfirmation();restoreRoute();notify('Local data updated from another tab.');}catch(e){fatal=e.message;cancelConfirmation();render();notify(e.message,{error:true});}});
window.addEventListener('load',typeset);document.addEventListener('visibilitychange',tick);setInterval(tick,500);
if(!fatal){try{if(db.attempts.some(a=>a.finishedAt===null&&a.deadline!==null&&Date.now()>=a.deadline))commit(d=>expire(d));}catch(e){fatal=e.message;}}
restoreRoute();
if('serviceWorker'in navigator&&['https:','http:'].includes(location.protocol))navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline installation unavailable:',e.message));

window.addEventListener('focus',()=>{if(page==='dashboard')refreshRecent();});
