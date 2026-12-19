import {contentKey} from './admin-records.js';
import {SCHEMA_VERSION, validateExam} from './exams.js';
import {languageTag} from './translations.js';
import {isId} from './validation.js';

export const newBank = () => ({revision:0,questions:[]});

export function validateBankQuestion(question) {
  if (!languageTag(question?.language)) throw Error('Choose a valid original language code.');
  return validateExam({
    schemaVersion:SCHEMA_VERSION,id:'bank',title:'Question bank',durationMinutes:null,language:'en',
    marking:{correct:1,incorrect:0,unattempted:0},questions:[question]
  }).questions[0];
}

export function importBankQuestions(exam, idFor) {
  return exam.questions.map(question => ({
    ...structuredClone(question),id:idFor(),language:languageTag(question.language) || languageTag(exam.language) || 'en'
  }));
}

export function isQuestionBank(bank) {
  return Number.isSafeInteger(bank?.revision) && Array.isArray(bank.questions) &&
    bank.questions.every(question => isId(question?.id));
}

export const BANK_CAPACITY = 3_500_000;

export function questionKey({id, ...question}) {
  return contentKey(question);
}

export function duplicateGroups(questions) {
  const groups = new Map();
  for (const question of questions) {
    const key = questionKey(question);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(question);
  }
  return [...groups.values()].filter(group => group.length > 1);
}
