import {attemptMode, canPractice} from '../domain/attempts.js';
import {answered, validResponse} from '../domain/scoring.js';
import {statusError} from '../browser/components/html.js';
import {clock} from '../browser/format.js';
import {palette, quizHTML} from './views/quiz.js';

export function mountQuiz({root, store, practice, render, navigate, guard, refreshPractice}) {
  let paletteOpen, checkedQuestion;
  const find = selector => root.querySelector(selector);
  const currentQuestion = attempt => store.exam(attempt.examId).questions.find(q => q.id === attempt.order[attempt.index]);

  function clearCheck() {
    checkedQuestion = undefined;
    find('.practice-feedback')?.remove();
  }

  let pending = Promise.resolve();
  const queue = work => {
    const next = pending.then(work);
    pending = next.catch(() => {});
    return next;
  };

  async function updateAnswer(value, source) {
    if (!source.isConnected || !await practice.answer(value) || !source.isConnected) return;
    const attempt = practice.current();
    const count = attempt.order.filter(id => answered(attempt.answers[id])).length;
    find('#answered-count').textContent = `${count} of ${attempt.order.length} answered`;
    find('#progress').style.width = `${100 * count / attempt.order.length}%`;
    find('#palette').innerHTML = palette(attempt);
    clearCheck();
    const warning = find('#numeric-warning');
    const check = find('[data-action=check-answer]');
    const valid = (!warning && !check) || validResponse(currentQuestion(attempt),value);
    if (warning) {
      warning.textContent = answered(value) && !valid
        ? 'Invalid numeric answer; it will be marked incorrect if submitted.' : 'Scientific notation is accepted.';
    }
    if (check) check.disabled = !valid;
    for (const option of root.querySelectorAll('.option')) {
      option.classList.toggle('chosen', option.querySelector('input').checked);
    }
  }

  async function jump(index) {
    if (!await practice.jump(index)) return;
    clearCheck();
    render();
    find('.question-text')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  function rerender(action) {
    render();
    find(`[data-action=${action}]`)?.focus({preventScroll:true});
  }

  root.addEventListener('change', ({target}) => {
    if (target.name === 'answer') {
      const value = [...root.querySelectorAll('input[name=answer]:checked')].map(option => option.value);
      guard(() => queue(() => updateAnswer(value,target)));
    }
  });
  root.addEventListener('input', ({target}) => {
    if (target.id === 'numeric') {
      const value = target.value;
      guard(() => queue(() => updateAnswer(value,target)));
    }
  });
  root.addEventListener('toggle', ({target}) => {
    if (target.id === 'question-navigation' && target.isConnected) paletteOpen = target.open;
  },true);

  return {
    view(attempt, message) {
      return quizHTML(store.exam(attempt.examId), attempt, statusError(message),
        paletteOpen ?? matchMedia('(min-width:831px)').matches, checkedQuestion);
    },
    reset() { paletteOpen = checkedQuestion = undefined; },
    showTime(ms) {
      const timer = find('#timer');
      if (timer) timer.textContent = clock(ms);
    },
    queue,
    actions:{
      async start({exam,mode}, source) {
        if (mode === 'practice') await refreshPractice(exam);
        if (!source.isConnected) return;
        if (mode === 'practice' && !canPractice(store.exam(exam))) {
          render();
          throw Error('Practice is unavailable for this exam.');
        }
        await practice.begin(exam,{mode});
      },
      resume: ({attempt}) => practice.resume(attempt),
      async retry({attempt}, source) {
        const saved = store.attempt(attempt);
        if (attemptMode(saved) === 'practice') await refreshPractice(saved.examId);
        if (source.isConnected) await practice.retry(attempt);
      },
      jump: ({index}) => jump(Number(index)),
      prev: () => jump(practice.current().index - 1),
      next: () => jump(practice.current().index + 1),
      language: async ({language}) => { if (await practice.setLanguage(language)) rerender('language'); },
      async clear() {
        if (!await practice.answer(null)) return;
        clearCheck();
        rerender('clear');
      },
      'check-answer'() {
        const attempt = practice.current();
        if (!attempt || attempt.finishedAt !== null || attemptMode(attempt) !== 'practice') return;
        const question = currentQuestion(attempt);
        if (!validResponse(question,attempt.answers[question.id])) return;
        checkedQuestion = question.id;
        render();
        find('.practice-feedback')?.focus();
      },
      async flag() { if (await practice.flag()) rerender('flag'); },
      exit: () => navigate('detail',practice.current().examId),
      submit: () => practice.submit()
    }
  };
}
