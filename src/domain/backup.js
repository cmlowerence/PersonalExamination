import {check, cloneJSON, isId, isNumber, isObject} from './validation.js';
import {validateExam} from './exams.js';
import {isNumericQuestion} from './exam-types.js';
import {examLanguages} from './translations.js';
import {validResponse} from './scoring.js';
import {validateQuestionTimes} from './timing.js';

export const STORAGE = 'personal-exam-v1';
export const freshDB = () => ({version:1, exams:[], attempts:[], theme:'light'});

function validateAttempt(attempt, exam) {
  const questions = new Map(exam.questions.map(q => [q.id, q]));
  const {startedAt, deadline, finishedAt, order, index, answers, optionOrder} = attempt;
  check(attempt.mode === undefined || ['test','practice'].includes(attempt.mode), 'attempt.mode', 'unknown mode');
  check(attempt.mode !== 'practice' || deadline === null, 'attempt.deadline', 'practice must be untimed');
  check(isNumber(startedAt) && (deadline === null || isNumber(deadline) && deadline > startedAt) &&
    (finishedAt === null || isNumber(finishedAt) && finishedAt >= startedAt && (deadline === null || finishedAt <= deadline)),
  'attempt', 'invalid timestamps');
  check(Array.isArray(order) && order.length && new Set(order).size === order.length && order.every(id => questions.has(id)),
    'attempt', 'invalid question order');
  check(Number.isInteger(index) && index >= 0 && index < order.length, 'attempt', 'invalid index');
  for (const key of ['visited', 'review']) {
    const ids = attempt[key];
    check(Array.isArray(ids) && new Set(ids).size === ids.length && ids.every(id => order.includes(id)), 'attempt', `invalid ${key}`);
  }
  validateQuestionTimes(attempt);
  if (attempt.language !== undefined) {
    check(examLanguages(exam).includes(attempt.language), 'attempt.language', 'unknown examination language');
  }
  check(isObject(answers) && isObject(optionOrder), 'attempt', 'invalid answers or option order');
  for (const [id, answer] of Object.entries(answers)) {
    const question = questions.get(id);
    check(order.includes(id) && question && (validResponse(question, answer) ||
      (isNumericQuestion(question) && typeof answer === 'string' && answer.length <= 100)), 'attempt', 'invalid saved answer');
  }
  for (const id of order) {
    const options = questions.get(id).options;
    if (!options) continue;
    const saved = optionOrder[id];
    check(Array.isArray(saved) && saved.length === options.length && new Set(saved).size === saved.length &&
      saved.every(key => options.some(option => option.id === key)), 'attempt', 'invalid option order');
  }
}

export function validateDB(db) {
  check(isObject(db) && db.version === 1 && Array.isArray(db.exams) && Array.isArray(db.attempts), 'backup', 'invalid backup structure');
  const exams = db.exams.map(validateExam);
  const byId = new Map(exams.map(exam => [exam.id, exam]));
  check(byId.size === exams.length, 'backup', 'duplicate exam IDs');
  const seen = new Set();
  for (const attempt of db.attempts) {
    check(isObject(attempt) && isId(attempt.id) && !seen.has(attempt.id) && byId.has(attempt.examId), 'attempt', 'invalid id or exam');
    seen.add(attempt.id);
    validateAttempt(attempt, byId.get(attempt.examId));
  }
  return {version:1, exams, attempts:cloneJSON(db.attempts), theme:db.theme === 'dark' ? 'dark' : 'light'};
}
