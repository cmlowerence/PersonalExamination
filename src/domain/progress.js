import {attemptMode} from './attempts.js';
import {topicKey, topicLabel} from './notebook.js';
import {score} from './scoring.js';

export function studyProgress(db, mode, examId) {
  const exams = new Map(db.exams.map(exam => [exam.id,exam]));
  const topics = new Map();
  const history = [];
  const completed = db.attempts.filter(attempt => attempt.finishedAt !== null && attemptMode(attempt) === mode &&
    (!examId || examId === attempt.examId)).sort((a,b) => b.finishedAt - a.finishedAt || b.startedAt - a.startedAt);
  for (const attempt of completed) {
    const exam = exams.get(attempt.examId);
    const {rows,score:marks,max,accuracy,correct,incorrect,skipped} = score(exam,attempt);
    history.push({attempt,exam,marks,max,accuracy,correct,incorrect,skipped});
    for (const {q,status} of rows) {
      const key = topicKey(q);
      const id = JSON.stringify([exam.id,key]);
      if (!topics.has(id)) topics.set(id,{exam,key,label:topicLabel(q),correct:0,incorrect:0,skipped:0});
      topics.get(id)[status]++;
    }
  }
  const coverage = [...topics.values()].map(topic => {
    const answered = topic.correct + topic.incorrect;
    return {...topic, accuracy:answered ? 100 * topic.correct / answered : null};
  }).sort((a,b) => (a.accuracy ?? -1) - (b.accuracy ?? -1) ||
    (b.incorrect + b.skipped) - (a.incorrect + a.skipped) || a.label.localeCompare(b.label));
  return {history,coverage};
}
