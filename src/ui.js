// Dynamic text and attribute values are escaped before they enter HTML templates.
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export const data = (key, value) => `data-${key}="${esc(value)}"`;
export const btn = (label, action, attrs = '', kind = 'secondary') =>
  `<button type="button" class="${kind}" data-action="${action}" ${attrs}>${label}</button>`;

export function examCardHTML({label, context, title, description, questions, duration, history, actions}) {
  const time = duration === null ? 'Untimed' : `${duration} min`;
  return `<article class="panel exam-card" aria-label="${esc(title)}">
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
