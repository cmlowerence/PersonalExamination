import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogueService} from '../lib/catalogue/service.js';
import {createQuestionBank} from '../lib/catalogue/question-bank.js';
import {memoryStore} from '../lib/storage/memory.js';
import {readAdminBackup, recoveryPlan} from '../src/domain/admin-backup.js';
import {createAttempt} from '../src/domain/attempts.js';
import {score} from '../src/domain/scoring.js';

const sample = () => JSON.parse(readFileSync(new URL('../examples/sample-exam.json',import.meta.url),'utf8'));
const query = args => new URLSearchParams(args);

function setup() {
  const storage = memoryStore();
  const catalogue = createCatalogueService(storage);
  const bank = createQuestionBank(storage);
  return {
    storage,bank,
    admin: (args = {}) => catalogue.read('admin',query(args)),
    publicExam: args => catalogue.read('exam',query(args)),
    publicList: () => catalogue.read('catalogue',query()),
    async change(body) {
      const {revision} = await catalogue.read('admin',query());
      return catalogue.write({catalogueRevision:revision,...body});
    },
    async bankChange(body) {
      const {revision} = await bank.read();
      return bank.write({bankRevision:revision,...body});
    }
  };
}

test('working drafts, category moves and banners preserve the live revision until promotion',async () => {
  const app = setup();
  const {id:categoryId} = await app.change({action:'saveCategory',name:'Original'});
  const {id:destination} = await app.change({action:'saveCategory',name:'Destination'});
  const exam = sample();
  const base = {action:'saveExam',categoryId,type:'mock_test',exam};
  const live = await app.change({...base,status:'published'});
  const {id} = live;
  const original = await app.publicExam({id,revision:live.revision});
  const attempt = createAttempt(original.exam);
  attempt.answers[exam.questions[0].id] = exam.questions[0].correctAnswers;
  const revised = structuredClone(exam);
  revised.title = 'Private working copy';
  revised.questions[0].correctAnswers = [revised.questions[0].options[0].id];
  const draft = await app.change({...base,id,status:'draft',exam:revised,categoryId:destination,practiceEnabled:true});
  assert.equal(draft.catalogue.exams[0].draft.revision,draft.revision);
  assert.equal(draft.catalogue.exams[0].revision,live.revision);
  assert.deepEqual((await app.publicExam({id,revision:live.revision,version:'draft'})).exam,exam);
  assert.equal((await app.publicList()).exams[0].draft,undefined);
  assert.equal((await app.publicList()).exams[0].practiceEnabled,false);
  await assert.rejects(app.publicExam({id,revision:draft.revision}),{status:404});
  assert.equal((await app.admin({id,version:'draft'})).exam.title,revised.title);
  await assert.rejects(app.change({action:'deleteCategory',id:destination}),{status:400});
  await app.change({action:'saveBanner',id,banner:' New '});
  assert.equal((await app.publicList()).exams[0].banner,'New');
  assert.equal((await app.admin({id,version:'draft'})).metadata.banner,'New');
  await assert.rejects(app.change({action:'saveBanner',id,banner:'x'.repeat(29)}),{status:400});
  await assert.rejects(app.change({action:'moveExams',ids:[id,'unknown'],categoryId:destination}),{status:404});
  assert.equal((await app.publicList()).exams[0].categoryId,categoryId);
  await assert.rejects(app.change({action:'moveExams',ids:[id],categoryId:destination,catalogueRevision:live.catalogue.revision}),{status:409});
  await app.change({action:'moveExams',ids:[id],categoryId:destination});
  assert.equal((await app.publicList()).exams[0].categoryId,destination);
  assert.equal((await app.admin({id,version:'draft'})).metadata.categoryId,destination);
  await app.change({action:'status',id,status:'draft'});
  assert.equal((await app.publicList()).exams.length,0);
  assert.equal((await app.admin({id,version:'draft'})).exam.title,revised.title);
  await app.change({action:'status',id,status:'published'});
  const published = (await app.publicList()).exams[0];
  assert.equal(published.revision,draft.revision);
  assert.equal(published.banner,'New');
  assert.equal(published.practiceEnabled,true);
  assert.equal((await app.publicExam({id,revision:draft.revision})).exam.title,revised.title);
  assert.equal(score(await app.storage.get(`exams/${id}/${live.revision}.json`),attempt).score,1);
  await app.change({...base,id,categoryId:destination,status:'draft'});
  await app.change({action:'discardDraft',id});
  assert.equal((await app.publicList()).exams[0].revision,draft.revision);
  await assert.rejects(app.admin({id,version:'draft'}),{status:404});
});

test('v2 recovery matches categories, preserves versions and safely skips a replay',async () => {
  const app = setup();
  const {id:categoryId} = await app.change({action:'saveCategory',name:'Science'});
  const exam = sample();
  const metadata = {categoryId,type:'mock_test',banner:'Featured'};
  const {id,revision} = await app.change({action:'saveExam',...metadata,status:'published',exam});
  const working = {...exam,title:'Working copy'};
  const legacy = {version:2,categories:[{id:'science',name:'SCIENCE'}],exams:[
    {metadata:{...metadata,categoryId:'science'},exam}
  ]};
  const backup = structuredClone(legacy);
  backup.exams[0].draft = {metadata:backup.exams[0].metadata,exam:working};
  const current = readAdminBackup({version:2,categories:[{id:categoryId,name:'Science'}],exams:[{metadata,exam}]});
  assert.equal(readAdminBackup(legacy).questions.length,0);
  const plan = recoveryPlan(readAdminBackup(backup),current);
  assert.equal(plan.categories.length,0);
  assert.equal(plan.categoryIds.get(plan.sourceIndex.get('science')),categoryId);
  assert.equal(plan.skippedExams,1);
  assert.deepEqual(plan.exams.map(entry => entry.exam.title),[working.title]);
  assert.throws(() => readAdminBackup({...backup,categories:[]}),/unknown category/);

  const request = {action:'recoverExam',...plan.exams[0].metadata,exam:working,categoryId};
  const recovered = await app.change(request);
  assert.equal(recovered.catalogue.exams.length,2);
  assert.equal(recovered.catalogue.exams[1].status,'draft');
  const replay = await app.change(request);
  assert.equal(replay.skipped,true);
  assert.equal(replay.catalogue.revision,recovered.catalogue.revision);
  assert.deepEqual((await app.publicExam({id,revision})).exam,exam);
});

test('bank bulk labels and deduplication retain distinct answers and reject stale edits',async () => {
  const app = setup();
  const {id:categoryId} = await app.change({action:'saveCategory',name:'Science'});
  const exam = sample();
  const {id,revision} = await app.change({action:'saveExam',categoryId,type:'mock_test',status:'draft',exam});
  const request = {action:'copyBankQuestions',examId:id,examRevision:revision,questionIds:[exam.questions[0].id]};
  const copied = await app.bankChange(request);
  const [first] = copied.questions;
  assert.equal(copied.added,1);
  assert.equal((await app.bankChange(request)).skipped,1);
  await app.bankChange({action:'saveBankQuestion',question:first});
  const different = {...first,explanation:'A distinct explanation.'};
  await app.bankChange({action:'saveBankQuestion',question:different});
  const unique = await app.bankChange({action:'removeBankDuplicates'});
  assert.deepEqual(unique.questions.map(item => item.explanation),[first.explanation,different.explanation]);
  assert.equal(unique.questions[0].id,first.id);
  const ids = unique.questions.map(question => question.id);
  await assert.rejects(app.bankChange({action:'bulkTagBankQuestions',ids:[...ids,'unknown'],field:'section',value:'Science'}),{status:400});
  assert.deepEqual(await app.bank.read(),{revision:unique.revision,questions:unique.questions});
  const tagged = await app.bankChange({action:'bulkTagBankQuestions',ids,field:'topic',value:'Revision'});
  assert.ok(tagged.questions.every(question => question.topic === 'Revision'));
  await assert.rejects(app.bank.write({action:'removeBankDuplicates',bankRevision:unique.revision}),{status:409});
  const recovered = await app.bankChange({action:'recoverBankQuestions',questions:tagged.questions});
  assert.equal(recovered.added,0);
  assert.equal(recovered.skipped,2);
  assert.deepEqual((await app.admin({id})).exam,exam);
});
