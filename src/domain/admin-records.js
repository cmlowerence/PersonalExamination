import {examTypes} from './exam-types.js';
import {validateExam} from './exams.js';
import {check} from './validation.js';

export const ADMIN_REQUEST_LIMIT = 3_500_000;

export function jsonBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function bannerLabel(value = '') {
  check(typeof value === 'string' && value.trim().length <= 28, 'Card banner', 'enter up to 28 characters');
  return value.trim();
}

export function listingSettings(input, previous) {
  const badges = input.badges === undefined ? previous?.badges || [] : input.badges;
  check(Array.isArray(badges) && badges.length <= 2, 'Card badges', 'use at most two badges');
  check(badges.every(badge => typeof badge === 'string' && badge.trim() && badge.trim().length <= 28),
    'Card badges', 'use 1–28 characters per badge');
  const cleaned = badges.map(badge => badge.trim());
  check(new Set(cleaned.map(badge => badge.toLowerCase())).size === cleaned.length,'Card badges','use two different badges');
  const displayOrder = input.displayOrder === undefined ? previous?.displayOrder ?? 0 : input.displayOrder;
  check(Number.isInteger(displayOrder) && Math.abs(displayOrder) <= 10000,'Display order','use a whole number from −10,000 to 10,000');
  const practiceEnabled = input.practiceEnabled === undefined ? previous?.practiceEnabled === true : input.practiceEnabled;
  check(typeof practiceEnabled === 'boolean','Practice mode','must be enabled or disabled');
  return {badges:cleaned, displayOrder, practiceEnabled};
}

export function catalogueExam(input) {
  check(typeof input.type === 'string' && Object.hasOwn(examTypes,input.type),'Test type','choose a valid examination type');
  const exam = validateExam(input.exam);
  check(exam.title.length <= 300 && (exam.description || '').length <= 4000,'Examination','title or description is too long');
  return {exam, type:input.type};
}

// Sort object keys for structural comparisons while preserving question and option order.
export function contentKey(value) {
  return JSON.stringify(value, (_, entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    return Object.fromEntries(Object.keys(entry).sort().map(key => [key,entry[key]]));
  });
}

export function listingKey(record) {
  return contentKey({categoryId:record.categoryId, type:record.type,
    ...listingSettings(record), banner:bannerLabel(record.banner)});
}
