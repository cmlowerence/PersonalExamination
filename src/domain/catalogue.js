// Existing V2 public snapshots use a server ID and immutable revision in their local ID.
const publicId = /^public-([a-f0-9]{32})-([a-f0-9]{32})$/;
export const snapshotId = ({id,revision}) => `public-${id}-${revision}`;
export const isPublicSnapshot = exam => publicId.test(exam.id);
export function snapshotRef(value) {
  const match = publicId.exec(value);
  return match && {id:match[1], revision:match[2]};
}
export function recentExams(exams, catalogue = null, limit = 6) {
  const published = new Set((catalogue?.exams || []).filter(e => e.status === 'published').map(snapshotId));
  return exams.filter(e => !isPublicSnapshot(e) || published.has(e.id)).slice(-limit).reverse();
}

export function categoryName(categories, id) {
  return categories.find(category => category.id === id)?.name;
}

export function categoryLabel(categories, category) {
  const parent = categoryName(categories,category.parentId);
  return parent ? `${parent} / ${category.name}` : category.name;
}

export function filterCatalogue({categories, exams}, {category, subcategory, type, term, sort}) {
  const ids = new Set([category, ...categories.filter(c => c.parentId === category).map(c => c.id)]);
  const search = term.trim().toLowerCase();
  const found = exams.filter(exam => (!category || ids.has(exam.categoryId)) &&
    (!subcategory || exam.categoryId === subcategory) && (!type || exam.type === type) &&
    (!search || [exam.title,exam.description,categoryName(categories,exam.categoryId) || 'General',...(exam.badges || [])]
      .join(' ').toLowerCase().includes(search)));
  const newest = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.title.localeCompare(b.title);
  if (sort === 'title') return found.sort((a,b) => a.title.localeCompare(b.title) || newest(a,b));
  if (sort === 'latest') return found.sort(newest);
  return found.sort((a,b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || newest(a,b));
}
