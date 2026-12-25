import {examLanguages} from '../../domain/translations.js';
import {data, esc} from './html.js';

const displayNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], {type:'language'}) : null;
const languageName = code => displayNames?.of(code) ?? code;
export const languageAttribute = code => code ? ` lang="${esc(code)}"` : '';

export function languageToggle(languages, current) {
  if (languages.length < 2) return '';
  const next = languages[(languages.indexOf(current) + 1) % languages.length];
  const code = current.toUpperCase();
  const label = esc(`${code}, question language ${languageName(current)}. Switch to ${languageName(next)}`);
  return `<button type="button" class="secondary language-toggle" data-action="language" ${data('language',next)} aria-label="${label}" title="${label}">
    <span class="ui-icon language-icon" aria-hidden="true"></span><span class="compact-label">${esc(code)}</span>
  </button>`;
}

export function languagePicker(exam, value, id) {
  const languages = examLanguages(exam);
  if (languages.length < 2) return '';
  return `<label class="language-picker">Question language<select${id ? ` id="${esc(id)}"` : ''}>
    ${languages.map(code => `<option value="${esc(code)}"${code === value ? ' selected' : ''}>${esc(languageName(code))}</option>`).join('')}
  </select></label>`;
}
