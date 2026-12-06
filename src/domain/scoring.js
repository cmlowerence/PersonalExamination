import {isNumericQuestion} from './exam-types.js';

export function markingRanges(exam) {
  const effective = exam.questions.map(q => q.marking || exam.marking);
  return Object.fromEntries(['correct', 'incorrect', 'unattempted'].map(kind => {
    const values = effective.map(m => m[kind]);
    return [kind, [Math.min(...values), Math.max(...values)]];
  }));
}

export const answered = value => Array.isArray(value) ? value.length > 0 : typeof value === 'string' && value.trim() !== '';

export function validResponse(question, value) {
  if (isNumericQuestion(question)) {
    if (typeof value !== 'string' || value.length > 100 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return false;
    const number = Number(value);
    return Number.isFinite(number) && (question.type !== 'integer' || Number.isSafeInteger(number));
  }
  return Array.isArray(value) && value.length > 0 && (question.type === 'multi_select' || value.length === 1) &&
    new Set(value).size === value.length && value.every(id => question.options.some(option => option.id === id));
}

export function grade(question, answer, base) {
  const marking = question.marking || base;
  if (!answered(answer)) return {status:'skipped', marks:marking.unattempted, max:marking.correct};

  let correct = false;
  if (validResponse(question, answer)) {
    correct = isNumericQuestion(question)
      ? Math.abs(Number(answer) - question.correctValue) <= (question.tolerance || 0)
      : answer.length === question.correctAnswers.length && question.correctAnswers.every(id => answer.includes(id));
  }
  const status = correct ? 'correct' : 'incorrect';
  return {status, marks:marking[status], max:marking.correct};
}

function summarize(rows) {
  const result = {correct:0, incorrect:0, skipped:0, score:0, max:0, negative:0, total:rows.length};
  for (const row of rows) {
    result[row.status]++;
    result.score += row.marks;
    result.max += row.max;
    if (row.marks < 0) result.negative += row.marks;
  }
  const attempted = result.correct + result.incorrect;
  result.accuracy = attempted ? 100 * result.correct / attempted : null;
  return result;
}

export function score(exam, attempt) {
  const questions = new Map(exam.questions.map(q => [q.id, q]));
  const rows = attempt.order.map(id => {
    const q = questions.get(id);
    const answer = attempt.answers[id];
    return {q, ...grade(q, answer, exam.marking), answer, timeMs:attempt.questionTimes?.[id] ?? null};
  });
  const groups = new Map();
  for (const row of rows) {
    const name = row.q.section;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  const sections = [...groups].map(([name, entries]) => ({name, ...summarize(entries)}));
  return {...summarize(rows), rows, sections};
}

export const formatMarks = value => Number(value.toFixed(6)).toString();
