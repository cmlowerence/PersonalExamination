import {examCardHTML, markingHTML} from './ui.js?v=1.2.0';
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
const types={mock_test:'Full-length mock',sectional_test:'Sectional test',topic_test:'Topic-wise test',previous_paper:'Previous-year paper',quiz:'Practice quiz'};
export async function api(path, body) {
  let response;
  try {
    response = await fetch('/api/' + path, {
      cache: 'no-store', credentials: 'same-origin',
      ...(body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json', 'X-PE-Request': '1'}, body: JSON.stringify(body)})
    });
  } catch {
    throw Error('Could not reach the server. Check your connection and try again.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw Error('The portal server is unavailable. Try again shortly.'); }
  if (!response.ok) throw Object.assign(Error(result?.error || 'The request failed. Try again.'), {status: response.status});
  return result;
}
export function mountCatalogue(root, onStart, onStartError) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = '1';
  root.innerHTML = `
    <div class="section-head catalogue-heading"><h2>Public examinations</h2>
      <span class="catalogue-count" role="status">Loading exams…</span></div>
    <div class="catalogue-filters panel">
      <div class="catalogue-tools public-filters">
        <label>Search exams<span class="search-field"><input type="search" placeholder="Search by title or category"></span></label>
        <label>Test type<select class="type-filter"></select></label>
        <label>Sort by<select class="sort-filter"><option value="preferred">Recommended</option><option value="latest">Recently updated</option><option value="title">Title A–Z</option></select></label>
      </div>
      <div class="category-tabs" role="group" aria-label="Category"></div>
      <label class="sub-filter" hidden>Subcategory<select></select></label>
    </div>
    <div class="card-grid"></div>`;
  const search = root.querySelector('input');
  const type = root.querySelector('.type-filter');
  const sort = root.querySelector('.sort-filter');
  const tabs = root.querySelector('.category-tabs');
  const subField = root.querySelector('.sub-filter');
  const sub = subField.querySelector('select');
  const status = root.querySelector('[role=status]');
  const cards = root.querySelector('.card-grid');
  type.append(new Option('All test types',''), ...Object.entries(types).map(([id,title]) => new Option(title,id)));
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
      const query = new URLSearchParams({id:exam.id, revision:exam.revision, summary:'1'});
      const result = await api('exam?' + query);
      exam.marking = result.metadata.marking;
      if (card.isConnected) card.querySelector('.card-marking').innerHTML = markingHTML(exam.marking);
    } catch {
      // Older catalogue entries can still be opened if their summaries cannot load.
    }
  }

  function emptyState(title, detail, button) {
    const panel = el('div', undefined, 'panel empty');
    const icon = el('span', undefined, 'empty-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.append(el('i', undefined, 'sheet-icon'));
    panel.append(icon, el('h3', title), el('p', detail), button);
    cards.replaceChildren(panel);
  }
  function draw() {
    if (!catalogue) return;
    const {categories, exams} = catalogue;
    const ids = new Set([category, ...categories.filter(c => c.parentId === category).map(c => c.id)]);
    const term = search.value.trim().toLowerCase();
    const nameOf = id => categories.find(c => c.id === id)?.name || 'General';
    const found = exams.filter(e => (!category || ids.has(e.categoryId)) &&
      (!sub.value || e.categoryId === sub.value) && (!type.value || e.type === type.value) &&
      (!term || [e.title,e.description,nameOf(e.categoryId),...(e.badges || [])].join(' ').toLowerCase().includes(term)));
    found.sort((a,b) => {
      const newest = () => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.title.localeCompare(b.title);
      if (sort.value === 'title') return a.title.localeCompare(b.title) || newest();
      if (sort.value === 'latest') return newest();
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || newest();
    });
    status.textContent = found.length + (found.length === 1 ? ' exam' : ' exams');
    observer?.disconnect();
    cards.replaceChildren();
    for (const exam of found) {
      cards.insertAdjacentHTML('beforeend', examCardHTML({
        label: types[exam.type] || exam.type, context: nameOf(exam.categoryId),
        title: exam.title, description: exam.description, questions: exam.questionCount,
        duration: exam.durationMinutes, badges: exam.badges, marking: exam.marking,
        actions: '<button type="button" class="primary start-public">Start exam</button>'
      }));
      const card = cards.lastElementChild;
      if (!exam.marking) {
        legacyCards.set(card, exam);
        if (observer) observer.observe(card);
        else loadMarking(card, exam);
      }
      const button = card.querySelector('.start-public');
      button.disabled = Boolean(pendingStart);
      if (pendingStart === exam) button.textContent = 'Loading…';
      button.addEventListener('click', async () => {
        pendingStart = exam;
        for (const start of cards.querySelectorAll('.start-public')) start.disabled = true;
        button.textContent = 'Loading…';
        try { await onStart(exam, () => root.isConnected); }
        catch (error) {
          if (root.isConnected) onStartError(error);
        } finally {
          pendingStart = null;
          for (const start of cards.querySelectorAll('.start-public')) {
            start.disabled = false;
            start.textContent = 'Start exam';
          }
          if (button.isConnected && document.activeElement === document.body) button.focus({preventScroll: true});
        }
      });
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

// Existing V2 public snapshots use a server ID and immutable revision in their local ID.
export const isPublicSnapshot = exam => /^public-[a-f0-9]{32}-[a-f0-9]{32}$/.test(exam.id);
export function recentExams(exams, catalogue = null, limit = 6) {
  const published = new Set((catalogue?.exams || []).filter(e => e.status === 'published').map(e => `public-${e.id}-${e.revision}`));
  return exams.filter(e => !isPublicSnapshot(e) || published.has(e.id)).slice(-limit).reverse();
}
