import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAttempt} from '../src/domain/attempts.js';
import {validateDB} from '../src/domain/backup.js';
import {validateExam} from '../src/domain/exams.js';
import {FIGURE_MAX_BASE64} from '../src/domain/figures.js';
import {importBankQuestions, validateBankQuestion} from '../src/domain/question-bank.js';
import {grade} from '../src/domain/scoring.js';
import {quizHTML} from '../src/public/views/quiz.js';
import {printHTML} from '../src/public/views/print.js';

const base64 = readFileSync(new URL('../icon-192.png',import.meta.url)).toString('base64');

function illustrated() {
  const exam = JSON.parse(readFileSync(new URL('../examples/sample-exam.json',import.meta.url),'utf8'));
  const q = exam.questions[0];
  const common = {mimeType:'image/png',base64};
  q.figures = [
    {...common,id:'map',placement:'question',alt:'An example map'},
    {...common,id:'choice',placement:'option',optionId:q.options[1].id,alt:'Second choice figure'},
    {...common,id:'solution',placement:'explanation',alt:'Solution diagram'}
  ];
  q.translations.hi.figureText = {map:{alt:'एक नक्शा',caption:'नक्शा देखें'}};
  return exam;
}

test('rejects invalid figure IDs, placements, translations, bytes and sizes',() => {
  const invalid = (change,pattern) => {
    const exam = illustrated();
    change(exam.questions[0]);
    assert.throws(() => validateExam(exam),pattern);
  };
  invalid(q => { q.figures[1].id = 'map'; },/unique figure ID/);
  invalid(q => { q.figures[1].optionId = 'missing'; },/existing answer option ID/);
  invalid(q => { q.figures[0].mimeType = 'image/svg+xml'; },/PNG, JPEG or WebP/);
  invalid(q => { q.figures[0].mimeType = 'image/jpeg'; },/invalid or truncated image/);
  invalid(q => { q.figures[0].base64 = 'AAAA'; },/invalid or truncated image/);
  invalid(q => { q.figures[0].base64 = base64.slice(0,-12); },/invalid or truncated image/);
  invalid(q => { q.figures[0].base64 = 'A'.repeat(FIGURE_MAX_BASE64+4); },/512 KiB/);
  invalid(q => { q.figures[0].alt = ''; },/describe what the image shows/);
  invalid(q => { q.translations.hi.figureText.missing = {alt:'Example'}; },/unknown figure/);
});

test('copied questions and backups keep figures and their translations',() => {
  const exam = validateExam(illustrated());
  const q = exam.questions[0];
  const [copied] = importBankQuestions(exam,() => 'bank-id');
  assert.deepEqual(validateBankQuestion(copied).figures,q.figures);
  assert.deepEqual(copied.translations.hi.figureText,q.translations.hi.figureText);
  const attempt = createAttempt(exam);
  const backup = validateDB(JSON.parse(JSON.stringify({version:1,exams:[exam],attempts:[attempt],theme:'light'})));
  assert.deepEqual(backup.exams[0].questions[0].figures,q.figures);

  const [numeric] = exam.questions.filter(question => question.type === 'numeric');
  assert.equal(grade(numeric,String(numeric.correctValue),exam.marking).status,'correct');
});

test('papers and the quiz use option IDs and withhold explanation figures until review',() => {
  const exam = validateExam(illustrated());
  const q = exam.questions[0];
  const a = createAttempt(exam);
  a.optionOrder[q.id].reverse();
  a.language = 'hi';
  const quiz = quizHTML(exam,a,'',false);
  const optionId = q.figures[1].optionId;
  assert.match(quiz,RegExp(`value="${optionId}"[^]*?alt="Second choice figure"[^]*?</label>`));
  assert.match(quiz,/alt="एक नक्शा" lang="hi"/);
  assert.doesNotMatch(quiz,/Solution diagram/);
  const paper = printHTML(exam,{attempt:a,language:'hi'});
  assert.match(paper,/Second choice figure/);
  assert.match(paper,/एक नक्शा/);
  assert.doesNotMatch(paper,/Solution diagram/);
  assert.match(printHTML(exam,{answerKey:true}),/Solution diagram/);
});
