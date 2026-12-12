import {check} from './validation.js';
import {isPublicSnapshot} from './catalogue.js';

export const attemptMode = attempt => attempt.mode ?? 'test';
export const attemptModeLabel = attempt => attemptMode(attempt) === 'practice' ? 'Practice' : 'Test';
export const canPractice = exam => !isPublicSnapshot(exam) || exam.practiceEnabled === true;

export function uid() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function shuffled(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createAttempt(exam, {subset = null, mode = 'test', now = Date.now(), rng = Math.random} = {}) {
  check(['test','practice'].includes(mode), 'attempt.mode', 'unknown attempt mode');
  check(mode !== 'practice' || canPractice(exam), 'attempt.mode', 'Practice is unavailable for this exam.');
  const questions = exam.questions.filter(q => !subset || subset.includes(q.id));
  check(questions.length > 0, 'attempt', 'no questions selected');
  const ids = questions.map(q => q.id);
  const order = exam.shuffleQuestions ? shuffled(ids, rng) : ids;
  const optionOrder = Object.fromEntries(questions.filter(q => q.options).map(q => {
    const options = q.options.map(option => option.id);
    return [q.id, exam.shuffleOptions && q.type !== 'true_false' ? shuffled(options, rng) : options];
  }));
  return {
    id:uid(), examId:exam.id, mode, startedAt:now,
    deadline:mode === 'practice' || exam.durationMinutes === null ? null : now + exam.durationMinutes * 60000,
    finishedAt:null, order, optionOrder, answers:{}, review:[], visited:[order[0]], index:0, reason:null, questionTimes:{}
  };
}
