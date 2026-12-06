import {answered, validResponse} from '../domain/scoring.js';
import {statusError} from '../browser/components/html.js';
import {clock} from '../browser/format.js';
import {palette, quizHTML} from './views/quiz.js';

export function mountQuiz({root, store, practice, render, navigate, guard}) {
  let paletteOpen;
  const find = selector => root.querySelector(selector);

  function updateAnswer(value) {
    if (!practice.answer(value)) return;
    const attempt = practice.current();
    const count = attempt.order.filter(id => answered(attempt.answers[id])).length;
    find('#answered-count').textContent = `${count} of ${attempt.order.length} answered`;
    find('#progress').style.width = `${100 * count / attempt.order.length}%`;
    find('#palette').innerHTML = palette(attempt);
    const warning = find('#numeric-warning');
    if (warning) {
      const question = store.exam(attempt.examId).questions.find(q => q.id === attempt.order[attempt.index]);
      warning.textContent = answered(value) && !validResponse(question,value)
        ? 'Invalid numeric answer; it will be marked incorrect if submitted.' : 'Scientific notation is accepted.';
    }
    for (const option of root.querySelectorAll('.option')) {
      option.classList.toggle('chosen', option.querySelector('input').checked);
    }
  }

  function jump(index) {
    if (!practice.jump(index)) return;
    render();
    find('.question-text')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  function rerender(action) {
    render();
    find(`[data-action=${action}]`)?.focus();
  }

  root.addEventListener('change', ({target}) => {
    if (target.name === 'answer') {
      guard(() => updateAnswer([...root.querySelectorAll('input[name=answer]:checked')].map(option => option.value)));
    }
    if (target.id === 'quiz-language') {
      guard(() => {
        if (!practice.setLanguage(target.value)) return;
        render();
        find('#quiz-language')?.focus({preventScroll:true});
      });
    }
  });
  root.addEventListener('input', ({target}) => {
    if (target.id === 'numeric') guard(() => updateAnswer(target.value));
  });
  root.addEventListener('toggle', ({target}) => {
    if (target.id === 'question-navigation' && target.isConnected) paletteOpen = target.open;
  },true);

  return {
    view(attempt, message) {
      return quizHTML(store.exam(attempt.examId), attempt, statusError(message),
        paletteOpen ?? matchMedia('(min-width:831px)').matches);
    },
    reset() { paletteOpen = undefined; },
    showTime(ms) {
      const timer = find('#timer');
      if (timer) timer.textContent = clock(ms);
    },
    actions:{
      start: ({exam}) => practice.begin(exam),
      resume: ({attempt}) => practice.resume(attempt),
      retry: ({attempt}) => practice.retry(attempt),
      jump: ({index}) => jump(Number(index)),
      prev: () => jump(practice.current().index - 1),
      next: () => jump(practice.current().index + 1),
      clear() { if (practice.answer(null)) rerender('clear'); },
      flag() { if (practice.flag()) rerender('flag'); },
      exit: () => navigate('detail',practice.current().examId),
      submit: () => practice.submit()
    }
  };
}
