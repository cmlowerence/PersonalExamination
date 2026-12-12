import {randomUUID} from 'node:crypto';

export const recordId = () => randomUUID().replaceAll('-', '');

export function publicRecord({path, ...exam}) {
  return {...exam, badges:exam.badges || [], displayOrder:exam.displayOrder ?? 0, practiceEnabled:exam.practiceEnabled === true};
}

export function catalogueView(data, admin) {
  const exams = admin ? data.exams : data.exams.filter(exam => exam.status === 'published');
  let categories = data.categories;
  if (!admin) {
    const used = new Set(exams.map(exam => exam.categoryId));
    const parents = new Set(categories.filter(category => used.has(category.id)).map(category => category.parentId));
    categories = categories.filter(category => used.has(category.id) || parents.has(category.id));
  }
  return {revision:data.revision, categories, exams:exams.map(publicRecord)};
}
