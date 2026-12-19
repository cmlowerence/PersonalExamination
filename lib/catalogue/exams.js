import {bannerLabel, catalogueExam, contentKey, listingKey, listingSettings} from '../../src/domain/admin-records.js';
import {validateExam} from '../../src/domain/exams.js';
import {markingRanges} from '../../src/domain/scoring.js';
import {fail, requireThat} from '../http.js';
import {publicRecord, recordId} from './records.js';

const statuses = ['draft','published'];
const validate = (guard, ...args) => {
  try { return guard(...args); }
  catch (error) { fail(400,error.message); }
};

function findExam(catalogue, id) {
  const exam = catalogue.exams.find(entry => entry.id === id);
  if (!exam) fail(404,'Exam not found');
  return exam;
}

async function readContent(storage, record) {
  const exam = await storage.get(record.path);
  if (!exam) fail(503,'Exam content unavailable');
  return exam;
}

export async function readExam(catalogue, storage, query, admin) {
  const id = query.get('id'), revision = query.get('revision');
  const current = catalogue.exams.find(e => e.id === id && (admin || e.status === 'published'));
  if (!current || (!admin && revision !== current.revision)) fail(404,'Exam not available; refresh the catalogue');
  const record = admin && query.get('version') === 'draft' ? catalogue.drafts?.[id] : current;
  if (!record) fail(404,'Working draft not found');
  const exam = await readContent(storage,record);
  const metadata = publicRecord({...record,banner:current.banner});
  metadata.marking ??= markingRanges(exam);
  return !admin && query.get('summary') === '1' ? {metadata} : {exam,metadata};
}

function checkedCategory(catalogue, id) {
  requireThat(catalogue.categories.some(c => c.id === id),'Choose a valid category');
  return id;
}

export function saveExam(catalogue, body) {
  const categoryId = checkedCategory(catalogue,body.categoryId);
  requireThat(statuses.includes(body.status),'Invalid publication status');
  const {exam,type} = validate(catalogueExam,body);
  const existing = body.id ? findExam(catalogue,body.id) : null;
  const id = existing?.id || recordId(), revision = recordId();
  const path = `exams/${id}/${revision}.json`;
  const previousDraft = catalogue.drafts?.[id];
  const entry = {
    id, revision, path, ...validate(listingSettings,body,previousDraft || existing),
    marking:markingRanges(exam), title:exam.title, description:exam.description || '',
    categoryId, type, status:body.status, questionCount:exam.questions.length,
    durationMinutes:exam.durationMinutes, updatedAt:new Date().toISOString()
  };
  if (existing && body.status === 'draft' && (existing.status === 'published' || previousDraft)) {
    catalogue.drafts ??= {};
    catalogue.drafts[id] = entry;
  } else if (existing) {
    Object.assign(existing,entry);
    if (catalogue.drafts) delete catalogue.drafts[id];
  } else {
    entry.banner = validate(bannerLabel,body.banner);
    catalogue.exams.push(entry);
  }
  return {result:{id,revision}, pending:{path,exam}};
}

export function importDrafts(catalogue, {exams, categoryId, type, practiceEnabled}) {
  requireThat(Array.isArray(exams) && exams.length >= 1 && exams.length <= 20,'Choose 1–20 examinations per import');
  requireThat(new Set(exams.map(exam => exam?.id)).size === exams.length,'Each imported feeder must have a distinct ID');
  const entries = exams.map((exam, index) => {
    try { return saveExam(catalogue,{exam, categoryId, type, practiceEnabled, status:'draft'}); }
    catch (error) { fail(error.status || 400,`Exam ${index + 1}: ${error.message}`); }
  });
  return {result:{ids:entries.map(entry => entry.result.id)}, revisions:entries.map(entry => entry.pending)};
}

export async function recoverExam(catalogue, body, storage) {
  const categoryId = checkedCategory(catalogue,body.categoryId);
  const {exam,type} = validate(catalogueExam,body);
  const fields = {...validate(listingSettings,body),banner:validate(bannerLabel,body.banner),categoryId,type};
  const key = listingKey(fields);
  const exact = contentKey(exam);
  for (const current of catalogue.exams) {
    for (const candidate of [current,catalogue.drafts?.[current.id]]) {
      if (candidate?.title !== exam.title || candidate.questionCount !== exam.questions.length) continue;
      if (listingKey({...candidate,banner:current.banner}) !== key) continue;
      if (contentKey(await readContent(storage,candidate)) === exact) return {result:{skipped:true}};
    }
  }
  return saveExam(catalogue,{...fields,exam,status:'draft'});
}

export async function saveCard(catalogue, body, storage) {
  const current = findExam(catalogue,body.id);
  const exam = catalogue.drafts?.[body.id] ?? current;
  Object.assign(exam,validate(listingSettings,body,exam));
  if (!exam.marking) exam.marking = markingRanges(await readContent(storage,exam));
}

export function saveBanner(catalogue, {id,banner}) {
  const exam = findExam(catalogue,id);
  exam.banner = validate(bannerLabel,banner);
}

export async function changeStatus(catalogue, {id,status}, storage) {
  const exam = findExam(catalogue,id);
  requireThat(statuses.includes(status),'Invalid publication status');
  if (status === 'published') {
    const draft = catalogue.drafts?.[id];
    const content = validate(validateExam,await readContent(storage,draft || exam));
    if (draft) {
      Object.assign(exam,draft);
      delete catalogue.drafts[id];
    }
    exam.marking ??= markingRanges(content);
  }
  exam.status = status;
  exam.updatedAt = new Date().toISOString();
}

export function discardDraft(catalogue, {id}) {
  findExam(catalogue,id);
  if (!catalogue.drafts?.[id]) fail(404,'Working draft not found');
  delete catalogue.drafts[id];
}

export function moveExams(catalogue, {ids,categoryId}) {
  checkedCategory(catalogue,categoryId);
  requireThat(Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length,'Select examinations to move');
  const exams = ids.map(id => findExam(catalogue,id));
  for (const exam of exams) {
    exam.categoryId = categoryId;
    const draft = catalogue.drafts?.[exam.id];
    if (draft) draft.categoryId = categoryId;
  }
  return {moved:exams.length};
}

export function deleteExam(catalogue, {id}) {
  const index = catalogue.exams.findIndex(exam => exam.id === id);
  if (index < 0) fail(404,'Exam not found');
  catalogue.exams.splice(index,1);
  if (catalogue.drafts) delete catalogue.drafts[id];
}
