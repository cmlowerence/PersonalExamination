import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAttempt} from '../src/domain/attempts.js';
import {examLanguages, questionText} from '../src/domain/translations.js';
import {finish, recordQuestionTime} from '../src/domain/timing.js';
import {freshDB, validateDB} from '../src/domain/backup.js';
import {makePrompt} from '../src/domain/prompt.js';
import {markingRanges, score} from '../src/domain/scoring.js';
import {validateExam} from '../src/domain/exams.js';
import {printHTML} from '../src/public/views/print.js';

const sample = () => JSON.parse(readFileSync(new URL('../examples/sample-exam.json', import.meta.url), 'utf8'));

test('translations keep option IDs and leave locked questions in their original language', () => {
  const exam = sample();
  const [first, numeric] = exam.questions;
  exam.language = 'EN';
  assert.deepEqual(examLanguages(validateExam(exam)), ['en','hi']);
  assert.equal(questionText(exam, first, 'hi').translation.options.b, '25 जनवरी 1971');
  const a = createAttempt(exam);
  a.language = 'hi';
  a.answers[first.id] = ['b'];
  assert.equal(score(exam, a).correct, 1);
  numeric.languageLocked = true;
  assert.throws(() => validateExam(exam), /language-locked/);
  delete numeric.translations;
  assert.equal(questionText(exam, numeric, 'hi').translation, undefined);
  assert.equal(questionText(exam, numeric, 'hi').language, 'en');
  delete first.translations.hi.options.b;
  assert.throws(() => validateExam(exam), /original ID/);
});

test('timing adds revisits, ignores overlap and stops at the deadline', () => {
  const exam = sample();
  const a = createAttempt(exam, {now:1000});
  recordQuestionTime(a, 'q001', 1000, 3500);
  recordQuestionTime(a, 'q001', 2800, 4000);
  a.index = 1;
  recordQuestionTime(a, 'q002', 5900, 8000);
  a.index = 0;
  recordQuestionTime(a, 'q001', a.deadline - 600, a.deadline + 500);
  finish(a,'manual',a.deadline + 500);
  recordQuestionTime(a, 'q001', a.deadline, a.deadline + 1200);
  const db = {...freshDB(),exams:[exam],attempts:[a]};
  assert.deepEqual(validateDB(db), db);
  assert.deepEqual(score(exam,a).rows.map(row => row.timeMs), [3600,2100,null,null,null]);
  const older = {...a, questionTimes:undefined, questionTimeCheckedAt:undefined};
  assert.equal(score(exam,validateDB({...db,attempts:[older]}).attempts[0]).rows[0].timeMs, null);
});

test('card marking summarizes question overrides and the print versions separate answers', () => {
  const exam = sample();
  exam.questions[0].marking = {correct:2,incorrect:-1,unattempted:-0.5};
  assert.deepEqual(markingRanges(exam), {correct:[1,2],incorrect:[-1,-0.25],unattempted:[-0.5,0]});
  const attempt = createAttempt(exam, {subset:['q001']});
  attempt.optionOrder.q001 = ['d','a','c','b'];
  const paper = printHTML(exam,{attempt,language:'hi'});
  const key = printHTML(exam,{attempt,language:'hi',answerKey:true});
  assert.match(paper,/Question paper/);
  assert.match(paper,/हिमाचल प्रदेश/);
  assert.doesNotMatch(paper,/Correct answer:|इस दिन हिमाचल प्रदेश पूर्ण राज्य बना/);
  assert.match(key,/Correct answer:<\/strong> D/);
  assert.match(key,/इस दिन हिमाचल प्रदेश पूर्ण राज्य बना/);
});

test('generated prompts request independent option explanations and optional separate PDFs', () => {
  const text = makePrompt({
    title:'General studies',count:70,duration:90,correct:2,incorrect:-0.5,extra:'History 60%, geography 40%',
    language:'en',translations:['hi'],pdf:true
  });
  assert.match(text,/self-contained explanation/);
  assert.match(text,/close distractors/);
  assert.match(text,/two separate PDF files/);
  const example = JSON.parse(text.slice(text.indexOf('{')));
  assert.doesNotThrow(() => validateExam(example));
  assert.equal(example.language,'en');
  assert.ok(example.questions[0].translations.hi.options.b);
});
