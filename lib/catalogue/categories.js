import {fail, requireThat} from '../http.js';
import {recordId} from './records.js';

export function saveCategory(catalogue, body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  requireThat(name.length > 0 && name.length <= 100,'Invalid name or label');
  const parentId = body.parentId || null;
  const existing = body.id ? catalogue.categories.find(c => c.id === body.id) : undefined;
  if (body.id && !existing) fail(404,'Category not found');
  if (parentId) {
    requireThat(catalogue.categories.some(c => c.id === parentId && !c.parentId) && parentId !== body.id,'Choose a top-level parent category');
    requireThat(!existing || !catalogue.categories.some(c => c.parentId === existing.id),'Move child categories first');
  }
  requireThat(!catalogue.categories.some(c => c.id !== body.id && c.parentId === parentId &&
    c.name.toLowerCase() === name.toLowerCase()),'Category already exists');
  const order = Number(body.order ?? 0);
  requireThat(Number.isInteger(order) && Math.abs(order) <= 10000,'Invalid category order');

  const category = {id:existing?.id || recordId(), name, parentId, order};
  if (existing) Object.assign(existing,category);
  else catalogue.categories.push(category);
  return {id:category.id};
}

export function deleteCategory(catalogue, {id}) {
  requireThat(!catalogue.categories.some(c => c.parentId === id) &&
    !catalogue.exams.some(exam => exam.categoryId === id || catalogue.drafts?.[exam.id]?.categoryId === id),
    'Move exams, working drafts, and child categories first');
  const index = catalogue.categories.findIndex(c => c.id === id);
  if (index < 0) fail(404,'Category not found');
  catalogue.categories.splice(index,1);
}
