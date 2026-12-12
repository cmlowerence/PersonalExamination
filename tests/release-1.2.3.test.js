import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attemptMode, createAttempt} from '../src/domain/attempts.js';
import {freshDB, validateDB} from '../src/domain/backup.js';
import {createCatalogueService} from '../lib/catalogue/service.js';
import {memoryStore} from '../lib/storage/memory.js';

const sample = JSON.parse(readFileSync(new URL('../examples/sample-exam.json',import.meta.url),'utf8'));

test('attempt modes enforce public opt-in and preserve earlier and offline attempts', () => {
  const id = `public-${'a'.repeat(32)}-${'b'.repeat(32)}`;
  const snapshot = {...sample,id};
  assert.throws(() => createAttempt(snapshot,{mode:'practice'}),/Practice is unavailable/);
  assert.equal(createAttempt(sample,{mode:'practice'}).deadline,null);
  const testAttempt = createAttempt(snapshot,{now:10_000});
  assert.equal(testAttempt.deadline,10_000 + sample.durationMinutes * 60_000);
  delete testAttempt.mode;
  snapshot.practiceEnabled = true;
  const practice = createAttempt(snapshot,{mode:'practice',now:10_000});
  assert.equal(practice.deadline,null);
  snapshot.practiceEnabled = false;
  const restored = validateDB({...freshDB(),exams:[snapshot],attempts:[testAttempt,practice]});
  assert.deepEqual(restored.attempts.map(attemptMode),['test','practice']);
  assert.throws(() => validateDB({...restored,attempts:[{...practice,deadline:20_000}]}),/practice must be untimed/);
});

test('batch import commits only validated drafts and keeps practice settings on their published revisions', async () => {
  const storage = memoryStore();
  const service = createCatalogueService(storage);
  const category = await service.write({action:'saveCategory',name:'Practice sets',catalogueRevision:0});
  const other = {...sample,id:'second',title:'Second draft'};
  const batch = {action:'importDrafts',categoryId:category.id,type:'mock_test',practiceEnabled:true,catalogueRevision:1};
  await assert.rejects(service.write({...batch,exams:[sample,{...other,questions:[]}]}),/Exam 2/);
  assert.equal((await storage.read()).data.revision,1);
  assert.equal((await storage.read()).data.exams.length,0);
  const imported = await service.write({...batch,exams:[sample,other]});
  assert.equal(new Set(imported.ids).size,2);
  assert.ok(imported.catalogue.exams.every(exam => exam.status === 'draft' && exam.practiceEnabled));
  assert.deepEqual((await service.read('catalogue',new URLSearchParams())).exams,[]);
  const [id] = imported.ids;
  const published = await service.write({action:'status',id,status:'published',catalogueRevision:2});
  const {revision} = published.catalogue.exams.find(exam => exam.id === id);
  const request = new URLSearchParams({id,revision});
  assert.equal((await service.read('exam',request)).metadata.practiceEnabled,true);
  await assert.rejects(service.write({action:'saveCard',id,practiceEnabled:'false',catalogueRevision:3}),/must be enabled or disabled/);
  await service.write({action:'saveCard',id,practiceEnabled:false,catalogueRevision:3});
  const {metadata} = await service.read('exam',request);
  assert.equal(metadata.practiceEnabled,false);
  assert.equal(metadata.revision,revision);
});
