import {check, isNumber, isObject} from './validation.js';

export function recordQuestionTime(attempt, qid, from, to) {
  if (attempt.finishedAt !== null || attempt.order[attempt.index] !== qid) return;
  const start = Math.max(attempt.startedAt, attempt.questionTimeCheckedAt ?? attempt.startedAt, from);
  const end = Math.min(attempt.deadline ?? Infinity, to);
  if (end <= start) return;
  attempt.questionTimes ??= {};
  attempt.questionTimes[qid] = (attempt.questionTimes[qid] || 0) + end - start;
  attempt.questionTimeCheckedAt = end;
}

export function validateQuestionTimes(attempt) {
  const limit = attempt.finishedAt ?? attempt.deadline ?? Infinity;
  const checkpoint = attempt.questionTimeCheckedAt;
  if (checkpoint !== undefined) {
    check(isNumber(checkpoint) && checkpoint >= attempt.startedAt && checkpoint <= limit,
      'attempt.questionTimeCheckedAt', 'invalid timestamp');
  }
  if (attempt.questionTimes === undefined) return;
  check(isObject(attempt.questionTimes), 'attempt.questionTimes', 'invalid times');
  let total = 0;
  for (const [qid, ms] of Object.entries(attempt.questionTimes)) {
    check(attempt.order.includes(qid) && isNumber(ms) && ms >= 0, 'attempt.questionTimes', 'invalid question or duration');
    total += ms;
  }
  check(isNumber(total) && total <= (checkpoint ?? limit) - attempt.startedAt + 0.01, 'attempt.questionTimes', 'time exceeds attempt duration');
}

export function finish(attempt, reason = 'manual', now = Date.now()) {
  if (attempt.finishedAt !== null) return false;
  const expired = attempt.deadline !== null && now >= attempt.deadline;
  attempt.finishedAt = expired ? attempt.deadline : Math.max(attempt.questionTimeCheckedAt ?? attempt.startedAt, now);
  attempt.reason = expired ? 'timeout' : reason;
  return true;
}

export function expiredAttempts(db, now = Date.now()) {
  return db.attempts.filter(a => a.finishedAt === null && a.deadline !== null && now >= a.deadline);
}

export function expire(db, now = Date.now()) {
  const expired = expiredAttempts(db, now);
  for (const attempt of expired) finish(attempt, 'timeout', now);
  return expired.length > 0;
}
