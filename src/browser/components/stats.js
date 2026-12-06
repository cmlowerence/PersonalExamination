import {esc} from './html.js';

export function statCards(items) {
  return items.map(({label,value,hint,id,emphasis}) => `<div class="panel">
    <span>${esc(label)}</span><strong${id ? ` id="${esc(id)}"` : ''}${emphasis ? ` class="${esc(emphasis)}"` : ''}>${esc(value)}</strong>
    ${hint ? `<small>${esc(hint)}</small>` : ''}
  </div>`).join('');
}
