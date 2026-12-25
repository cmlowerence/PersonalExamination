import {check, cloneJSON, isId, isNumber, isObject, isText} from './validation.js';
import {validateFigures} from './figures.js';
import {isNumericQuestion, questionTypes} from './exam-types.js';
import {languageTag, validateLanguage} from './translations.js';

export const SCHEMA_VERSION = '1.0';

export function parseJSON(text, maxLength = 10_000_000) {
  if (text.length > maxLength) throw Error('File is too large (10 MB limit).');
  return JSON.parse(text.replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*\n/i, '').replace(/\n```\s*$/, ''));
}

function validateMarking(marking, path) {
  check(isObject(marking), path, 'expected marking object');
  for (const kind of ['correct', 'incorrect', 'unattempted']) {
    const value = marking[kind];
    check(isNumber(value) && Math.abs(value) <= 100000, path + '.' + kind, 'expected finite number, magnitude ≤ 100000');
  }
  check(marking.correct > 0 && marking.incorrect <= 0 && marking.unattempted <= 0,
    path, 'correct must be positive; deductions must be zero or negative');
}

function validateNumeric(question, path) {
  const integer = question.type === 'integer';
  check(isNumber(question.correctValue), path + '.correctValue', 'required finite number');
  if (integer) check(Number.isSafeInteger(question.correctValue), path + '.correctValue', 'expected safe integer');
  if (question.tolerance !== undefined) {
    check(isNumber(question.tolerance) && question.tolerance >= 0 && (!integer || question.tolerance === 0),
      path + '.tolerance', 'invalid tolerance');
  }
  check(question.options === undefined && question.correctAnswers === undefined, path, 'numeric questions must not contain options/correctAnswers');
}

function validateChoices(question, path) {
  check(Array.isArray(question.options) && question.options.length >= 2 && question.options.length <= 10,
    path + '.options', 'expected 2–10 options');
  const ids = new Set();
  for (const [i, option] of question.options.entries()) {
    check(isObject(option) && isId(option.id) && !ids.has(option.id) && isText(option.text),
      `${path}.options[${i}]`, 'unique id and text required');
    ids.add(option.id);
  }
  const answers = question.correctAnswers;
  check(Array.isArray(answers) && answers.length > 0 && new Set(answers).size === answers.length && answers.every(id => ids.has(id)),
    path + '.correctAnswers', 'must reference distinct existing options');
  check(question.type === 'multi_select' || answers.length === 1, path + '.correctAnswers', 'exactly one answer required');
  if (question.type === 'true_false') {
    check(ids.size === 2 && ids.has('true') && ids.has('false'), path + '.options', 'true_false requires IDs true and false');
  }
  if (question.optionExplanations !== undefined) {
    check(isObject(question.optionExplanations), path + '.optionExplanations', 'expected object');
    for (const [id, explanation] of Object.entries(question.optionExplanations)) {
      check(ids.has(id) && isText(explanation), path + '.optionExplanations', 'unknown option or empty explanation');
    }
  }
}

function validateQuestion(question, path, seen, language) {
  check(isObject(question), path, 'expected object');
  check(isId(question.id) && !seen.has(question.id), path + '.id', 'must be valid and unique');
  seen.add(question.id);
  for (const key of ['question', 'section', 'explanation']) {
    check(isText(question[key]), path + '.' + key, 'required');
  }
  check(questionTypes.includes(question.type), path + '.type', 'unsupported question type');
  for (const key of ['topic', 'difficulty', 'additionalInfo', 'passage']) {
    check(question[key] === undefined || typeof question[key] === 'string', path + '.' + key, 'expected text');
  }
  if (question.difficulty !== undefined) {
    check(['easy', 'moderate', 'hard'].includes(question.difficulty), path + '.difficulty', 'expected easy, moderate or hard');
  }
  if (question.marking !== undefined) validateMarking(question.marking, path + '.marking');
  if (question.references !== undefined) {
    check(Array.isArray(question.references) && question.references.every(isText), path + '.references', 'expected text array');
  }
  if (isNumericQuestion(question)) validateNumeric(question, path);
  else validateChoices(question, path);
  validateFigures(question, path);
  validateLanguage(question, language, path);
}

export function validateExam(exam) {
  check(isObject(exam), 'exam', 'expected object');
  check(exam.schemaVersion === SCHEMA_VERSION, 'schemaVersion', 'expected "1.0"');
  check(isId(exam.id), 'id', 'use unique letters, digits, underscores or hyphens');
  check(isText(exam.title), 'title', 'required');
  check(exam.description === undefined || typeof exam.description === 'string', 'description', 'expected text');
  check(exam.durationMinutes === null || (isNumber(exam.durationMinutes) && exam.durationMinutes > 0 && exam.durationMinutes <= 1440),
    'durationMinutes', 'use null for untimed or 0 < minutes ≤ 1440');
  validateMarking(exam.marking, 'marking');
  check(exam.practiceEnabled === undefined || typeof exam.practiceEnabled === 'boolean', 'practiceEnabled', 'expected boolean');
  const language = languageTag(exam.language);
  if (exam.language !== undefined) check(language, 'language', 'use a language code such as en or hi');
  for (const key of ['shuffleQuestions', 'shuffleOptions']) {
    check(exam[key] === undefined || typeof exam[key] === 'boolean', key, 'expected boolean');
  }
  check(Array.isArray(exam.questions) && exam.questions.length >= 1 && exam.questions.length <= 1000,
    'questions', 'expected 1–1000 questions');
  const seen = new Set();
  for (const [i, question] of exam.questions.entries()) {
    validateQuestion(question, `questions[${i}]`, seen, language || 'en');
  }
  return cloneJSON(exam);
}
