import {api, fetchExam} from '../browser/api.js';
import {element as el} from '../browser/dom.js';
import {markingHTML} from '../browser/components/exam-card.js';
import {categoryName, filterCatalogue} from '../domain/catalogue.js';
import {examTypes} from '../domain/exam-types.js';
import {catalogueHTML, emptyCatalogue, publicCard} from './views/catalogue.js';

export function mountCatalogue(root, onStart, onStartError) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = '1';
  root.innerHTML = catalogueHTML();
  const search = root.querySelector('input');
  const type = root.querySelector('.type-filter');
  const sort = root.querySelector('.sort-filter');
  const tabs = root.querySelector('.category-tabs');
  const subField = root.querySelector('.sub-filter');
  const sub = subField.querySelector('select');
  const status = root.querySelector('[role=status]');
  const cards = root.querySelector('.card-grid');
  type.append(new Option('All test types',''), ...Object.entries(examTypes).map(([id,title]) => new Option(title,id)));
  let category = '', catalogue, pendingStart;
  const legacyCards = new WeakMap();
  const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      loadMarking(target, legacyCards.get(target));
    }
  }, {rootMargin: '100px'}) : null;

  async function loadMarking(card, exam) {
    try {
      const result = await fetchExam(exam.id, exam.revision, true);
      exam.marking = result.metadata.marking;
      if (card.isConnected) card.querySelector('.card-marking').innerHTML = markingHTML(exam.marking);
    } catch {
      // Older catalogue entries can still be opened if their summaries cannot load.
    }
  }

  function emptyState(title, detail, button) {
    cards.replaceChildren(emptyCatalogue(title, detail, button));
  }

  function draw() {
    if (!catalogue) return;
    const {categories, exams} = catalogue;
    const found = filterCatalogue(catalogue, {
      category, subcategory:sub.value, type:type.value, term:search.value, sort:sort.value
    });
    status.textContent = found.length + (found.length === 1 ? ' exam' : ' exams');
    observer?.disconnect();
    cards.replaceChildren();
    for (const exam of found) {
      cards.insertAdjacentHTML('beforeend', publicCard(exam, categoryName(categories,exam.categoryId) || 'General'));
      const card = cards.lastElementChild;
      if (!exam.marking) {
        legacyCards.set(card, exam);
        if (observer) observer.observe(card);
        else loadMarking(card, exam);
      }
      for (const button of card.querySelectorAll('.start-public')) {
        button.disabled = Boolean(pendingStart);
        if (pendingStart?.exam === exam && pendingStart.mode === button.dataset.mode) button.setAttribute('aria-busy','true');
        button.addEventListener('click', async () => {
          const {mode} = button.dataset;
          const practiceEnabled = exam.practiceEnabled === true;
          pendingStart = {exam,mode};
          for (const start of cards.querySelectorAll('.start-public')) start.disabled = true;
          button.setAttribute('aria-busy','true');
          try { await onStart(exam, () => root.isConnected, mode); }
          catch (error) {
            if (root.isConnected) onStartError(error);
          } finally {
            pendingStart = null;
            if (root.isConnected && practiceEnabled !== (exam.practiceEnabled === true)) draw();
            for (const start of cards.querySelectorAll('.start-public')) {
              start.disabled = false;
              start.removeAttribute('aria-busy');
            }
            if (button.isConnected && document.activeElement === document.body) button.focus({preventScroll: true});
          }
        });
      }
    }
    if (found.length) return;
    if (exams.length) {
      const reset = el('button', 'Clear filters', 'secondary');
      reset.addEventListener('click', () => {
        search.value = type.value = '';
        sort.value = 'preferred';
        selectCategory('');
        search.focus();
      });
      emptyState('No matching exams', 'Try another search or clear your filters.', reset);
    } else {
      const sample = el('button', 'Load sample exam', 'secondary');
      sample.dataset.action = 'sample';
      emptyState('No public exams yet', 'Try the sample examination while the catalogue is empty.', sample);
    }
  }

  const byOrder = (a,b) => a.order - b.order || a.name.localeCompare(b.name);
  function selectCategory(id) {
    category = id;
    for (const button of tabs.children) button.setAttribute('aria-pressed', String(button.dataset.cat === id));
    const children = catalogue.categories.filter(c => c.parentId === id).sort(byOrder);
    sub.replaceChildren(new Option('All subcategories',''), ...children.map(c => new Option(c.name,c.id)));
    subField.hidden = !id || !children.length;
    draw();
  }
  search.addEventListener('input', draw);
  type.addEventListener('change', draw);
  sort.addEventListener('change', draw);
  sub.addEventListener('change', draw);
  async function load() {
    try {
      const result = await api('catalogue');
      if (!root.isConnected) return;
      if (!Array.isArray(result?.categories) || !Array.isArray(result?.exams)) throw Error('Invalid catalogue');
      catalogue = result;
      tabs.replaceChildren();
      const top = catalogue.categories.filter(c => !c.parentId).sort(byOrder);
      for (const c of [{id:'', name:'All categories'}, ...top]) {
        const button = el('button', c.name, 'category');
        button.type = 'button';
        button.dataset.cat = c.id;
        button.addEventListener('click', () => selectCategory(c.id));
        tabs.append(button);
      }
      selectCategory('');
    } catch {
      if (!root.isConnected) return;
      status.textContent = 'Catalogue unavailable';
      const retry = el('button', 'Retry', 'secondary');
      retry.addEventListener('click', () => {
        retry.disabled = true;
        status.textContent = 'Loading exams…';
        load();
      });
      emptyState('Couldn’t load public exams', 'Open My saved exams to continue practicing offline.', retry);
    }
  }
  load();
  return () => observer?.disconnect();
}
