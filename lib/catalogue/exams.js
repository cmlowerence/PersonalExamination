import {examTypes} from '../../src/domain/exam-types.js';
import {validateExam} from '../../src/domain/exams.js';
import {markingRanges} from '../../src/domain/scoring.js';
import {fail, requireThat} from '../http.js';
import {publicRecord, recordId} from './records.js';

const statuses = ['draft','published'];

function cardDetails(body, existing) {
  const badges = body.badges === undefined ? existing?.badges || [] : body.badges;
  requireThat(Array.isArray(badges) && badges.length <= 2,'Use at most two badges');
  requireThat(badges.every(badge => typeof badge === 'string' && badge.trim() && badge.trim().length <= 28),
    'Badges need 1–28 characters each');
  const cleaned = badges.map(badge => badge.trim());
  requireThat(new Set(cleaned.map(badge => badge.toLowerCase())).size === cleaned.length,'Use two different badges');
  const displayOrder = body.displayOrder === undefined ? existing?.displayOrder ?? 0 : body.displayOrder;
  requireThat(Number.isInteger(displayOrder) && Math.abs(displayOrder) <= 10000,'Display order must be a whole number from −10,000 to 10,000');
  const practiceEnabled = body.practiceEnabled === undefined ? existing?.practiceEnabled === true : body.practiceEnabled;
  requireThat(typeof practiceEnabled === 'boolean','Practice mode must be enabled or disabled');
  return {badges:cleaned, displayOrder, practiceEnabled};
}

export async function readExam(catalogue, storage, query, admin) {
  const id = query.get('id'), revision = query.get('revision');
  const record = catalogue.exams.find(e => e.id === id && (admin || e.status === 'published'));
  if (!record || (!admin && revision !== record.revision)) fail(404,'Exam not available; refresh the catalogue');
  const exam = await storage.get(record.path);
  if (!exam) fail(503,'Exam content unavailable');
  const metadata = publicRecord(record);
  metadata.marking ??= markingRanges(exam);
  return !admin && query.get('summary') === '1' ? {metadata} : {exam,metadata};
}

export function saveExam(catalogue, body) {
  requireThat(catalogue.categories.some(c => c.id === body.categoryId),'Choose a valid category');
  requireThat(typeof body.type === 'string' && Object.hasOwn(examTypes,body.type),'Invalid examination type');
  requireThat(statuses.includes(body.status),'Invalid publication status');
  let exam;
  try { exam = validateExam(body.exam); }
  catch (error) { fail(400,error.message); }
  requireThat(exam.title.length <= 300 && (exam.description || '').length <= 4000,'Title or description too long');
  const existing = body.id ? catalogue.exams.find(e => e.id === body.id) : null;
  if (body.id && !existing) fail(404,'Exam not found');

  const id = existing?.id || recordId(), revision = recordId();
  const path = `exams/${id}/${revision}.json`;
  const entry = {
    id, revision, path, ...cardDetails(body,existing), marking:markingRanges(exam), title:exam.title, description:exam.description || '',
    categoryId:body.categoryId, type:body.type, status:body.status, questionCount:exam.questions.length,
    durationMinutes:exam.durationMinutes, updatedAt:new Date().toISOString()
  };
  if (existing) Object.assign(existing,entry);
  else catalogue.exams.push(entry);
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

function findExam(catalogue, id) {
  const exam = catalogue.exams.find(entry => entry.id === id);
  if (!exam) fail(404,'Exam not found');
  return exam;
}

export async function saveCard(catalogue, body, storage) {
  const exam = findExam(catalogue,body.id);
  Object.assign(exam,cardDetails(body,exam));
  if (!exam.marking) {
    const content = await storage.get(exam.path);
    if (!content) fail(503,'Exam content unavailable');
    exam.marking = markingRanges(content);
  }
}

export function changeStatus(catalogue, {id,status}) {
  const exam = findExam(catalogue,id);
  requireThat(statuses.includes(status),'Invalid publication status');
  exam.status = status;
  exam.updatedAt = new Date().toISOString();
}

export function deleteExam(catalogue, {id}) {
  const index = catalogue.exams.findIndex(exam => exam.id === id);
  if (index < 0) fail(404,'Exam not found');
  catalogue.exams.splice(index,1);
}
