import {ADMIN_REQUEST_LIMIT, bannerLabel, catalogueExam, contentKey, listingKey, listingSettings} from './admin-records.js';
import {BANK_CAPACITY, isQuestionBank, questionKey, validateBankQuestion} from './question-bank.js';
import {check, isId, isObject, isText} from './validation.js';

const encoder = new TextEncoder();
const bytes = value => encoder.encode(JSON.stringify(value)).length;

export function readAdminBackup(raw) {
  check(isObject(raw) && raw.version === 2 && Array.isArray(raw.categories) && Array.isArray(raw.exams),
    'Backup','choose a version 2 administration backup');
  const categories = raw.categories.map(category => {
    check(isId(category?.id) && isText(category.name) && category.name.trim().length <= 100,
      'Backup category','invalid category ID or name');
    const {parentId = null, order = 0} = category;
    check(parentId === null || isId(parentId),'Backup category','invalid parent ID');
    check(Number.isInteger(order) && Math.abs(order) <= 10000,'Backup category','invalid sort order');
    return {id:category.id,name:category.name.trim(),parentId,order};
  });
  const byId = new Map(categories.map(category => [category.id,category]));
  check(byId.size === categories.length,'Backup','duplicate category IDs');
  for (const {parentId} of categories) {
    check(parentId === null || byId.has(parentId) && byId.get(parentId).parentId === null,
      'Backup category','parent must be a top-level category in the backup');
  }
  check(new Set(categories.map(category => categoryKey(category,byId))).size === categories.length,
    'Backup category','duplicate category name under the same parent');

  const exams = raw.exams.flatMap(entry => entry?.draft === undefined ? [entry] : [entry,entry.draft]).map(entry => {
    check(isObject(entry?.metadata) && byId.has(entry.metadata.categoryId),'Backup exam','unknown category');
    const {metadata} = entry;
    const {exam,type} = catalogueExam({exam:entry.exam,type:metadata.type});
    return {exam,metadata:{categoryId:metadata.categoryId,type,...listingSettings(metadata),banner:bannerLabel(metadata.banner)}};
  });

  const bank = raw.questionBank;
  check(bank === undefined || isQuestionBank(bank),'Backup','invalid question bank');
  const questions = bank ? bank.questions.map(validateBankQuestion) : [];
  check(new Set(questions.map(question => question.id)).size === questions.length,'Backup','duplicate bank question IDs');
  return {categories,exams,questions};
}

function categoryKey(category, byId) {
  const parent = byId.get(category.parentId);
  return JSON.stringify([parent?.name.toLowerCase() ?? null,category.name.toLowerCase()]);
}

function indexCategories(categories) {
  const byId = new Map(categories.map(category => [category.id,category]));
  return new Map(categories.map(category => [category.id,categoryKey(category,byId)]));
}

function examKey({exam,metadata}, index) {
  const key = listingKey({...metadata,categoryId:index.get(metadata.categoryId)});
  return JSON.stringify([key,contentKey(exam)]);
}

export function recoveryPlan(incoming, current, catalogueRevision = 0) {
  const currentIndex = indexCategories(current.categories);
  const categoryIds = new Map([...currentIndex].map(([id,key]) => [key,id]));
  const sourceIndex = indexCategories(incoming.categories);
  const categories = incoming.categories.filter(category => !categoryIds.has(sourceIndex.get(category.id)))
    .sort((a,b) => Number(!!a.parentId) - Number(!!b.parentId));
  const existingExams = new Set(current.exams.map(entry => examKey(entry,currentIndex)));
  const exams = incoming.exams.filter(entry => {
    const key = examKey(entry,sourceIndex);
    if (existingExams.has(key)) return false;
    existingExams.add(key);
    return true;
  });
  const existingQuestions = new Set(current.questions.map(questionKey));
  const questions = incoming.questions.filter(question => {
    const key = questionKey(question);
    if (existingQuestions.has(key)) return false;
    existingQuestions.add(key);
    return true;
  });
  const finalBankSize = bytes({revision:Number.MAX_SAFE_INTEGER,questions:[
    ...current.questions,...questions.map(question => ({...question,id:'0'.repeat(32)}))
  ]});
  // New categories receive a 32-character server ID.
  const oversizedExams = exams.filter(({exam,metadata},index) => bytes({
    action:'recoverExam',catalogueRevision:catalogueRevision + categories.length + index,
    ...metadata,categoryId:categoryIds.get(sourceIndex.get(metadata.categoryId)) || '0'.repeat(32),exam
  }) > ADMIN_REQUEST_LIMIT);
  const oversizedQuestion = questions.some(question => bytes({
    action:'recoverBankQuestions',bankRevision:Number.MAX_SAFE_INTEGER,questions:[question]
  }) > ADMIN_REQUEST_LIMIT);
  return {
    categories,categoryIds,sourceIndex,exams,questions,oversizedExams,
    skippedExams:incoming.exams.length - exams.length,
    skippedQuestions:incoming.questions.length - questions.length,
    bankFits:finalBankSize <= BANK_CAPACITY && !oversizedQuestion
  };
}

export function recoveryBankBatches(questions) {
  const batches = [];
  let batch = [], size = 0;
  for (const question of questions) {
    const entry = bytes(question) + 1;
    if (batch.length && size + entry > 400_000) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(question);
    size += entry;
  }
  if (batch.length) batches.push(batch);
  return batches;
}
