import {attemptMode, attemptModeLabel, canPractice, createAttempt} from '../domain/attempts.js';
import {answered, score} from '../domain/scoring.js';
import {expire, expiredAttempts, finish, recordQuestionTime} from '../domain/timing.js';
import {confirmationOpen, confirmAction, notify} from '../browser/components/feedback.js';

export function createPractice({store, route, navigate, showTime, onExpire}) {
  let checkpoint;
  let timerError;
  const current = () => route().page === 'exam' ? store.attempt(route().id) : undefined;
  const updateAttempt = (db,id) => db.attempts.find(a => a.id === id);

  function update(change, now = Date.now()) {
    store.update(db => {
      if (checkpoint) {
        const attempt = updateAttempt(db,checkpoint.attempt);
        if (attempt) recordQuestionTime(attempt,checkpoint.question,checkpoint.from,now);
      }
      change(db);
    });
    if (checkpoint) checkpoint.from = Math.max(checkpoint.from,now);
  }

  function sync() {
    const attempt = !document.hidden && !confirmationOpen() ? current() : undefined;
    const question = attempt?.finishedAt === null ? attempt.order[attempt.index] : null;
    if (!question) checkpoint = undefined;
    else if (checkpoint?.attempt !== attempt.id || checkpoint.question !== question) {
      checkpoint = {attempt:attempt.id, question, from:Date.now()};
    }
  }

  function pause() {
    if (!checkpoint) return;
    try {
      if (store.attempt(checkpoint.attempt)?.finishedAt === null && Date.now() > checkpoint.from) update(() => {});
    } finally {
      checkpoint = undefined;
    }
  }

  function resume(id) {
    const attempt = store.attempt(id);
    if (!attempt) throw Error('Attempt not found.');
    navigate(attempt.finishedAt === null ? 'exam' : 'results',id);
  }

  function begin(examId, {subset = null, mode = 'test'} = {}) {
    const exam = store.exam(examId);
    if (!exam) throw Error('Exam not found.');
    const existing = store.data.attempts.find(a => a.examId === examId && a.finishedAt === null);
    if (existing) {
      if (subset) throw Error('Finish the existing attempt before starting a new one.');
      resume(existing.id);
      if (mode !== attemptMode(existing)) notify(`Resumed your in-progress ${attemptModeLabel(existing).toLowerCase()} attempt.`);
      return;
    }
    const attempt = createAttempt(exam,{subset,mode});
    store.update(db => db.attempts.push(attempt));
    resume(attempt.id);
  }

  function tick() {
    if (store.error) return;
    const now = Date.now();
    try {
      const expired = expiredAttempts(store.data,now);
      if (expired.length) {
        update(db => expire(db,now),now);
        onExpire(expired);
      }
      const attempt = current();
      if (attempt) showTime(attempt.deadline === null ? now - attempt.startedAt : attempt.deadline - now);
      if (checkpoint && now - checkpoint.from >= 10_000) update(() => {},now);
      timerError = null;
    } catch (error) {
      if (timerError !== error.message) notify(error.message,{error:true});
      timerError = error.message;
    }
  }

  function liveAttempt() {
    const attempt = current();
    if (!attempt || attempt.finishedAt !== null) return null;
    if (attempt.deadline !== null && Date.now() >= attempt.deadline) {
      tick();
      return null;
    }
    return attempt;
  }

  function edit(change) {
    const attempt = liveAttempt();
    if (!attempt) return false;
    update(db => change(updateAttempt(db,attempt.id)));
    return true;
  }

  async function submit() {
    const attempt = liveAttempt();
    if (!attempt) return;
    const skipped = attempt.order.filter(id => !answered(attempt.answers[id])).length;
    const unanswered = skipped === 1 ? '1 question is unanswered.' : `${skipped} questions are unanswered.`;
    pause();
    const confirmed = await confirmAction({
      title:'Submit examination?', message:`${unanswered} Submission finalizes this attempt.`, label:'Submit exam'
    });
    if (!confirmed) {
      sync();
      return;
    }
    const ongoing = current();
    if (ongoing?.id !== attempt.id || ongoing.finishedAt !== null) return;
    update(db => finish(updateAttempt(db,attempt.id)));
    navigate('results',attempt.id);
    if (store.attempt(attempt.id).reason === 'timeout') notify('Time expired. Exam submitted.');
  }

  function jump(index) {
    const attempt = liveAttempt();
    if (!attempt || index < 0 || index >= attempt.order.length) return false;
    return edit(a => {
      a.index = index;
      const id = a.order[index];
      if (!a.visited.includes(id)) a.visited.push(id);
    });
  }

  return {
    begin, current, jump, pause, resume, submit, sync, tick,
    resetClock() { checkpoint = undefined; },
    flag() {
      return edit(a => {
        const id = a.order[a.index];
        a.review = a.review.includes(id) ? a.review.filter(question => question !== id) : [...a.review,id];
      });
    },
    answer(value) {
      return edit(a => {
        const id = a.order[a.index];
        if (answered(value)) a.answers[id] = value;
        else delete a.answers[id];
      });
    },
    setLanguage(code) { return edit(a => { a.language = code; }); },
    retry(id) {
      const a = store.attempt(id), exam = store.exam(a.examId);
      begin(exam.id, {
        subset:score(exam,a).rows.filter(row => row.status !== 'correct').map(row => row.q.id),
        mode:canPractice(exam) ? attemptMode(a) : 'test'
      });
    }
  };
}
