import {formatMarks} from './engine.js?v=1.2.0';

// Dynamic text and attribute values are escaped before they enter HTML templates.
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export const data = (key, value) => `data-${key}="${esc(value)}"`;
export const btn = (label, action, attrs = '', kind = 'secondary') =>
  `<button type="button" class="${kind}" data-action="${action}" ${attrs}>${label}</button>`;

export function markingHTML(marking) {
  if (!marking) return '';
  const range = (values, format) => values[0] === values[1] ? format(values[0]) :
    `${format(values[0])} to ${format(values[1])}`;
  const wrong = marking.incorrect[0] < 0 ? 'Wrong ' + range(marking.incorrect, formatMarks) : '';
  const skipped = marking.unattempted?.[0] < 0 ? 'Skip ' + range(marking.unattempted, formatMarks) : '';
  const deductions = [wrong, skipped].filter(Boolean).join(' · ');
  return `<span class="mark-chip positive">Correct ${range(marking.correct, n => '+' + formatMarks(n))}</span>
    <span class="mark-chip ${deductions ? 'negative' : 'neutral'}">${deductions || 'No negative marking'}</span>`;
}

export function examCardHTML({label, context, title, description, questions, duration, history, actions, badges = [], marking}) {
  const time = duration === null ? 'Untimed' : `${duration} min`;
  return `<article class="panel exam-card" aria-label="${esc(title)}">
    <div class="card-top">
      <div class="card-badges">${badges.slice(0, 2).map(badge => `<span class="exam-badge">${esc(badge)}</span>`).join('')}</div>
      <div class="card-marking">${markingHTML(marking)}</div>
    </div>
    <div class="card-label"><span class="exam-type">${esc(label)}</span>${context ? `<span>${esc(context)}</span>` : ''}</div>
    <h3>${esc(title)}</h3>
    ${description ? `<p class="card-description">${esc(description)}</p>` : ''}
    <div class="card-bottom">
      <div class="card-facts">
        <span><i class="sheet-icon" aria-hidden="true"></i>${esc(questions)} ${questions === 1 ? 'question' : 'questions'}</span>
        <span><i class="clock-icon" aria-hidden="true"></i>${esc(time)}</span>
      </div>
      ${history ? `<p class="card-history">${esc(history)}</p>` : ''}
      <div class="actions">${actions}</div>
    </div>
  </article>`;
}

export function mountTabs(list, onSelect) {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  function select(id, {focus = false} = {}) {
    const active = tabs.find(tab => tab.id === id);
    if (!active) return;
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    }
    if (focus) active.focus();
    onSelect?.(id);
  }
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => select(tab.id));
    tab.addEventListener('keydown', event => {
      const offset = {ArrowLeft: -1, ArrowRight: 1}[event.key];
      const next = offset ? (index + offset + tabs.length) % tabs.length :
        event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
      if (next === null) return;
      event.preventDefault();
      select(tabs[next].id, {focus: true});
    });
  }
  return select;
}
