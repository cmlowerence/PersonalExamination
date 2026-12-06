// Dynamic text and attribute values are escaped before they enter HTML templates.
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export const data = (key, value) => `data-${key}="${esc(value)}"`;
export const iconLabel = (label, icon) =>
  `<span class="ui-icon" aria-hidden="true">${icon}</span><span class="compact-label">${label}</span>`;
export const btn = (label, action, attrs = '', kind = 'secondary', icon = '') =>
  `<button type="button" class="${kind}" data-action="${action}" ${attrs}>${icon ? iconLabel(label, icon) : label}</button>`;

export function heading(kicker, title, description = '') {
  return `<div class="heading"><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1>
    ${description ? `<p>${esc(description)}</p>` : ''}</div>`;
}

export function statusError(message) {
  return `<p id="error" class="error" ${message ? '' : 'hidden'}>${esc(message)}</p>`;
}
