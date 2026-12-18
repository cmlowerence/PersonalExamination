import {grade} from './scoring.js';

export const topicLabel = question => question.topic?.trim() || question.section.trim();
const normalizeTopic = text => text.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase();
export const topicKey = question => normalizeTopic(topicLabel(question));

export function groupByTopic(items, questionFor) {
  const topics = new Map();
  for (const item of items) {
    const q = questionFor(item);
    const key = topicKey(q);
    if (!topics.has(key)) topics.set(key,{key,label:topicLabel(q),items:[]});
    topics.get(key).items.push(item);
  }
  return [...topics.values()].sort((a,b) => a.label.localeCompare(b.label));
}

export function notebookTopics(db) {
  const exams = new Map(db.exams.map(exam => [exam.id,exam]));
  const questionMaps = new Map();
  const seen = new Map();
  const entries = [];
  const completed = db.attempts.filter(attempt => attempt.finishedAt !== null).reverse()
    .sort((a,b) => b.finishedAt - a.finishedAt || b.startedAt - a.startedAt);

  for (const attempt of completed) {
    const exam = exams.get(attempt.examId);
    if (!exam) continue;
    if (!seen.has(exam.id)) {
      seen.set(exam.id,new Set());
      questionMaps.set(exam.id,new Map(exam.questions.map(q => [q.id,q])));
    }
    const previous = seen.get(exam.id);
    const questions = questionMaps.get(exam.id);
    const flags = new Set(attempt.review);
    for (const id of attempt.order) {
      if (previous.has(id)) continue;
      previous.add(id);
      const question = questions.get(id);
      const {status} = grade(question,attempt.answers[id],exam.marking);
      const flagged = flags.has(id);
      if (status !== 'correct' || flagged) entries.push({exam,question,attempt,status,flagged});
    }
  }
  return groupByTopic(entries,entry => entry.question);
}

export function filterNotebook(topics, {exam, term, status}) {
  const query = normalizeTopic(term);
  return topics.filter(topic => topic.key.includes(query)).map(topic => ({
    ...topic, items:topic.items.filter(entry => (!exam || entry.exam.id === exam) &&
      (!status || (status === 'flagged' ? entry.flagged : entry.status === status)))
  })).filter(topic => topic.items.length);
}
