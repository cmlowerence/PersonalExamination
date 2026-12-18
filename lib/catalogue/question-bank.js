import {importBankQuestions, isQuestionBank, newBank, validateBankQuestion} from '../../src/domain/question-bank.js';
import {fail, requireThat} from '../http.js';
import {recordId} from './records.js';

const path = 'question-bank.json';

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
      const questions = data.questions.slice();
      switch (body.action) {
        case 'saveBankQuestion': {
          const index = questions.findIndex(question => question.id === body.id);
          if (body.id && index < 0) fail(404,'Question not found');
          const id = body.id || recordId();
          let question;
          try { question = validateBankQuestion({...body.question,id}); }
          catch (error) { fail(400,error.message); }
          if (index < 0) questions.push(question);
          else questions[index] = question;
          break;
        }
        case 'copyBankQuestions': {
          const {data:catalogue} = await storage.read();
          const source = catalogue.exams.find(exam => exam.id === body.examId);
          if (!source) fail(404,'Source exam not found');
          if (source.revision !== body.examRevision) fail(409,'Source exam changed. Refresh the catalogue and try again.');
          const exam = await storage.get(source.path);
          if (!exam) fail(503,'Source exam content is unavailable');
          const ids = body.questionIds;
          requireThat(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length,'Choose questions to copy');
          const selected = new Set(ids);
          const matches = exam.questions.filter(question => selected.has(question.id));
          requireThat(matches.length === ids.length,'Unknown source question');
          questions.push(...importBankQuestions({...exam,questions:matches},recordId));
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
      const next = {revision:data.revision + 1,questions};
      if (Buffer.byteLength(JSON.stringify(next)) > 3_500_000) fail(413,'Question bank size limit reached');
      if (!await storage.write(next,etag,path)) fail(409,'Question bank changed. Refresh it before saving again.');
      return next;
    }
  };
}
