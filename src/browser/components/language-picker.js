import {examLanguages} from '../../domain/translations.js';
import {esc} from './html.js';

const displayNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], {type:'language'}) : null;
const languageName = code => displayNames?.of(code) ?? code;
export const languageAttribute = code => code ? ` lang="${esc(code)}"` : '';

export function languagePicker(exam, value, id) {
  const languages = examLanguages(exam);
  if (languages.length < 2) return '';
  return `<label class="language-picker">Question language<select id="${id}">
    ${languages.map(code => `<option value="${esc(code)}"${code === value ? ' selected' : ''}>${esc(languageName(code))}</option>`).join('')}
  </select></label>`;
}
