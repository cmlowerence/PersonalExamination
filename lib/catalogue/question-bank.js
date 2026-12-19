import {BANK_CAPACITY, duplicateGroups, importBankQuestions, isQuestionBank, newBank, questionKey, validateBankQuestion} from '../../src/domain/question-bank.js';
import {fail, requireThat} from '../http.js';
import {recordId} from './records.js';

const path = 'question-bank.json';

function validated(question) {
  try { return validateBankQuestion(question); }
  catch (error) { fail(400,error.message); }
}

function addUnique(questions, candidates) {
  const keys = new Set(questions.map(questionKey));
  let added = 0;
  for (const question of candidates) {
    const key = questionKey(question);
    if (keys.has(key)) continue;
    keys.add(key);
    questions.push(question);
    added++;
  }
  return {added, skipped:candidates.length - added};
}

function tagQuestions(questions, {ids,field,value}) {
  requireThat(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length,'Select bank questions');
  requireThat(['section','topic','difficulty'].includes(field) && typeof value === 'string','Choose a question field and value');
  const selected = new Set(ids);
  requireThat(questions.filter(question => selected.has(question.id)).length === selected.size,'Unknown bank question');
  return questions.map(question => {
    if (!selected.has(question.id)) return question;
    const next = {...question,[field]:value.trim()};
    if (field !== 'section' && !next[field]) delete next[field];
    return validated(next);
  });
}

export function createQuestionBank(storage) {
  async function load() {
    const snapshot = await storage.read(path,newBank);
    if (!isQuestionBank(snapshot.data)) fail(503,'Question bank is unavailable');
    return snapshot;
  }

  return {
    async read() { return (await load()).data; },
    async write(body) {
      const {data,etag} = await load();
      if (body.bankRevision !== data.revision) fail(409,'Question bank changed. Refresh it before saving again.');
      let questions = data.questions.slice();
      let counts;
      switch (body.action) {
        case 'saveBankQuestion': {
          const index = questions.findIndex(question => question.id === body.id);
          if (body.id && index < 0) fail(404,'Question not found');
          const question = validated({...body.question,id:body.id || recordId()});
          if (index < 0) questions.push(question);
          else questions[index] = question;
          break;
        }
        case 'copyBankQuestions': {
          const {data:catalogue} = await storage.read();
          const source = catalogue.exams.find(exam => exam.id === body.examId);
          if (!source) fail(404,'Source exam not found');
          const record = body.examRevision === source.revision ? source : catalogue.drafts?.[source.id];
          if (!record || record.revision !== body.examRevision) fail(409,'Source exam changed. Refresh the catalogue and try again.');
          const exam = await storage.get(record.path);
          if (!exam) fail(503,'Source exam content is unavailable');
          const ids = body.questionIds;
          requireThat(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length,'Choose questions to copy');
          const selected = new Set(ids);
          const matches = exam.questions.filter(question => selected.has(question.id));
          requireThat(matches.length === ids.length,'Unknown source question');
          counts = addUnique(questions,importBankQuestions({...exam,questions:matches},recordId));
          break;
        }
        case 'recoverBankQuestions': {
          requireThat(Array.isArray(body.questions) && body.questions.length,'Choose questions to recover');
          const incoming = body.questions.map(question => validated({...question,id:recordId()}));
          counts = addUnique(questions,incoming);
          break;
        }
        case 'bulkTagBankQuestions':
          questions = tagQuestions(questions,body);
          break;
        case 'removeBankDuplicates': {
          const duplicateIds = new Set(duplicateGroups(questions).flatMap(group => group.slice(1).map(question => question.id)));
          questions = questions.filter(question => !duplicateIds.has(question.id));
          break;
        }
        case 'deleteBankQuestion': {
          const index = questions.findIndex(question => question.id === body.id);
          if (index < 0) fail(404,'Question not found');
          questions.splice(index,1);
          break;
        }
        default: fail(400,'Unknown question bank action');
      }
      if (counts?.added === 0) return {...data,...counts};
      const next = {revision:data.revision + 1,questions};
      if (Buffer.byteLength(JSON.stringify(next)) > BANK_CAPACITY) fail(413,'Question bank size limit reached');
      if (!await storage.write(next,etag,path)) fail(409,'Question bank changed. Refresh it before saving again.');
      return {...next,...counts};
    }
  };
}
