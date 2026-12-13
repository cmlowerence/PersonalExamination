import test from 'node:test';
import assert from 'node:assert/strict';
import {filterNotebook, notebookTopics} from '../src/domain/notebook.js';

const marking = {correct:1, incorrect:-0.25, unattempted:0};
const q = (id, topic, section = 'Mathematics') => ({
  id, topic, section, type:'single_select', correctAnswers:['a'], options:[{id:'a'},{id:'b'}]
});
const attempt = (id, examId, finishedAt, order, answers, review = []) => ({
  id, examId, finishedAt, startedAt:0, order, answers, review
});

test('the notebook uses the latest submitted result and leaves other topics intact after a drill', () => {
  const exam = {id:'algebra',marking,questions:[q('first','Linear equations'),q('other',''),q('flagged',' linear  equations ')]};
  const original = attempt('test',exam.id,100,['first','other','flagged'],{first:['b'],flagged:['a']},['flagged']);
  const active = attempt('active',exam.id,null,['first'],{first:['a']});
  const db = {exams:[exam],attempts:[original,active]};
  const before = notebookTopics(db);
  const linear = before.find(topic => topic.key === 'linear equations');
  assert.deepEqual(linear.items.map(entry => [entry.question.id,entry.status,entry.flagged]),[
    ['first','incorrect',false],['flagged','correct',true]
  ]);
  db.attempts.push(attempt('practice',exam.id,200,['first'],{first:['a']}));
  const after = notebookTopics(db);
  assert.deepEqual(after.find(topic => topic.key === 'linear equations').items.map(entry => entry.question.id),['flagged']);
  assert.equal(after.find(topic => topic.key === 'mathematics').items[0].status,'skipped');
});

test('topic, exam and status filters keep same-ID questions from separate exam versions independent', () => {
  const exams = ['version-one','version-two'].map(id => ({id,marking,questions:[q('q1','Motion')]}));
  const topics = notebookTopics({exams,attempts:[
    attempt('one','version-one',100,['q1'],{q1:['b']}),
    attempt('two','version-two',200,['q1'],{q1:['a']},['q1'])
  ]});
  assert.equal(topics[0].items.length,2);
  const flagged = filterNotebook(topics,{term:' MOT ',exam:'version-two',status:'flagged'});
  assert.equal(flagged[0].items[0].attempt.id,'two');
  assert.deepEqual(filterNotebook(topics,{term:'Force',exam:'',status:''}),[]);
  assert.deepEqual(filterNotebook(topics,{term:'',exam:'version-one',status:'flagged'}),[]);
});
