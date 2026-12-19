import {fetchExam} from '../browser/api.js';
import {attemptModeLabel} from '../domain/attempts.js';
import {snapshotId, snapshotRef} from '../domain/catalogue.js';
import {markingHTML, practiceBadge} from '../browser/components/exam-card.js';
import {btn, data, esc, heading, statusError} from '../browser/components/html.js';

const back = '<a class="navlink" href="#home">Back to public exams</a>';

export function mountPrepare({root, store, startPublic, navigate}) {
  const summaries = new WeakMap();

  function draw(panel, exam) {
    const ongoing = store.data.attempts.find(a => a.examId === snapshotId(exam) && a.finishedAt === null);
    const practice = exam.practiceEnabled === true;
    const duration = exam.durationMinutes === null ? 'Untimed' : `${exam.durationMinutes} min`;
    const testNote = exam.durationMinutes === null ? 'Answers and explanations are available after submission.' :
      'The timer begins when you start the test. Answers and explanations are available after submission.';
    const controls = ongoing ? btn(`Resume ${attemptModeLabel(ongoing).toLowerCase()}`,'resume',data('attempt',ongoing.id),'primary') :
      btn('Start test','confirm-start',data('mode','test'),'primary') +
      (practice ? btn('Start practice','confirm-start',data('mode','practice')) : '');
    panel.innerHTML = `${heading('Before you start',exam.title,exam.description)}
      <section class="panel" aria-label="Exam details">
        ${exam.banner ? `<p><span class="exam-badge" dir="auto">${esc(exam.banner)}</span></p>` : ''}
        <div class="card-facts prepare-facts"><span>${esc(exam.questionCount)} ${exam.questionCount === 1 ? 'question' : 'questions'}</span>
          <span>Test duration ${esc(duration)}</span>${practice ? practiceBadge : ''}</div>
        <div class="card-marking">${markingHTML(exam.marking)}</div>
        ${ongoing ? '<p>You have an attempt in progress. Resume it to continue.</p>' :
          `<p>${testNote}</p>${practice ? '<p>Practice is untimed and lets you check each answer as you go.</p>' : ''}`}
        ${statusError('')}
        <div class="actions">${controls}${back}</div>
      </section>`;
    document.title = `${exam.title} · Personal Exam`;
  }

  return {
    view: () => `<div id="prepare-exam" class="prepare-exam">${heading('Before you start','Exam overview')}
      <div class="panel"><p role="status">Loading exam details…</p>${back}</div></div>`,
    async load(id) {
      const panel = root.querySelector('#prepare-exam');
      const ref = snapshotRef(id);
      try {
        const {metadata} = await fetchExam(ref.id,ref.revision,true);
        if (!panel.isConnected) return;
        if (!metadata || snapshotId(metadata) !== id) throw Error('Exam version changed. Open the exam from Explore again.');
        summaries.set(panel,metadata);
        draw(panel,metadata);
      } catch (error) {
        if (!panel.isConnected) return;
        panel.innerHTML = `${heading('Before you start','Couldn’t load exam details')}
          <div class="panel"><p role="alert">${esc(error.message)}</p><div class="actions">
          ${btn('Retry','retry-overview',data('exam',id),'primary')}${back}</div></div>`;
      }
    },
    actions:{
      'retry-overview': ({exam}) => navigate('prepare',exam),
      async 'confirm-start'({mode}, source) {
        const panel = source.closest('#prepare-exam');
        const metadata = summaries.get(panel);
        const buttons = panel.querySelectorAll('[data-action=confirm-start]');
        for (const button of buttons) button.disabled = true;
        source.setAttribute('aria-busy','true');
        const previous = metadata.practiceEnabled;
        try { await startPublic(metadata, () => panel.isConnected, mode); }
        catch (error) {
          if (!panel.isConnected) return;
          if (previous !== metadata.practiceEnabled) draw(panel,metadata);
          throw error;
        } finally {
          for (const button of buttons) button.disabled = false;
          source.removeAttribute('aria-busy');
        }
      }
    }
  };
}
