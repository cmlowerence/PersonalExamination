import {attemptMode, attemptModeLabel, canPractice, createAttempt} from '../domain/attempts.js';
import {answered, score} from '../domain/scoring.js';
import {expire, expiredAttempts, finish, recordQuestionTime} from '../domain/timing.js';
import {confirmationOpen, confirmAction, notify} from '../browser/components/feedback.js';

export function createPractice({store, route, navigate, showTime, onExpire}) {
  let checkpoint;
  let timerError, ticking;
  const current = () => route().page === 'exam' ? store.attempt(route().id) : undefined;
  const updateAttempt = (db,id) => db.attempts.find(a => a.id === id);

  async function update(change, now = Date.now()) {
    const active = checkpoint;
    await store.update(db => {
      if (active) {
        const attempt = updateAttempt(db,active.attempt);
        if (attempt) recordQuestionTime(attempt,active.question,active.from,now);
      }
      change(db);
    },['attempts']);
    if (active) active.from = Math.max(active.from,now);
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
    const saved = store.attempt(checkpoint.attempt)?.finishedAt === null && Date.now() > checkpoint.from
      ? update(() => {}) : undefined;
    checkpoint = undefined;
    return saved;
  }

  function resume(id) {
    const attempt = store.attempt(id);
    if (!attempt) throw Error('Attempt not found.');
    return navigate(attempt.finishedAt === null ? 'exam' : 'results',id);
  }

  async function begin(examId, {subset = null, mode = 'test'} = {}) {
    const exam = store.exam(examId);
    if (!exam) throw Error('Exam not found.');
    const existing = store.data.attempts.find(a => a.examId === examId && a.finishedAt === null);
    if (existing) {
      if (subset) throw Error('Finish the existing attempt before starting a new one.');
      await resume(existing.id);
      if (mode !== attemptMode(existing)) notify(`Resumed your in-progress ${attemptModeLabel(existing).toLowerCase()} attempt.`);
      return;
    }
    const attempt = createAttempt(exam,{subset,mode});
    await store.update(db => {
      if (db.attempts.some(a => a.examId === examId && a.finishedAt === null)) throw Error('An attempt is already in progress.');
      db.attempts.push(attempt);
    },['attempts']);
    await resume(attempt.id);
  }

  async function tick() {
    if (store.error || ticking) return;
    ticking = true;
    const now = Date.now();
    try {
      const expired = expiredAttempts(store.data,now);
      if (expired.length) {
        await update(db => expire(db,now),now);
        await onExpire(expired);
      }
      const attempt = current();
      if (attempt) showTime(attempt.deadline === null ? now - attempt.startedAt : attempt.deadline - now);
      if (checkpoint && now - checkpoint.from >= 10_000) await update(() => {},now);
      timerError = null;
    } catch (error) {
      if (timerError !== error.message) notify(error.message,{error:true});
      timerError = error.message;
    } finally { ticking = false; }
  }

  function liveAttempt() {
    const attempt = current();
    if (!attempt || attempt.finishedAt !== null) return null;
    if (attempt.deadline !== null && Date.now() >= attempt.deadline) {
      void tick();
      return null;
    }
    return attempt;
  }

  async function edit(change) {
    const attempt = liveAttempt();
    if (!attempt) return false;
    let updated = false;
    await update(db => {
      const saved = updateAttempt(db,attempt.id);
      if (saved?.finishedAt !== null || (saved.deadline !== null && Date.now() >= saved.deadline)) return;
      change(saved);
      updated = true;
    });
    return updated;
  }

  async function submit() {
    const attempt = liveAttempt();
    if (!attempt) return;
    const skipped = attempt.order.filter(id => !answered(attempt.answers[id])).length;
    const unanswered = skipped === 1 ? '1 question is unanswered.' : `${skipped} questions are unanswered.`;
    await pause();
    if (!liveAttempt() || current()?.id !== attempt.id) return;
    const confirmed = await confirmAction({
      title:'Submit examination?', message:`${unanswered} Submission finalizes this attempt.`, label:'Submit exam'
    });
    if (!confirmed) {
      sync();
      return;
    }
    const ongoing = current();
    if (ongoing?.id !== attempt.id || ongoing.finishedAt !== null) return;
    await update(db => finish(updateAttempt(db,attempt.id)));
    await navigate('results',attempt.id);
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
      return begin(exam.id, {
        subset:score(exam,a).rows.filter(row => row.status !== 'correct').map(row => row.q.id),
        mode:canPractice(exam) ? attemptMode(a) : 'test'
      });
    }
  };
}
