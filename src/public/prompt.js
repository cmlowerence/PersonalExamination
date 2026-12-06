import {clearNotice, notify} from '../browser/components/feedback.js';
import {downloadLink} from '../browser/files.js';
import {makePrompt} from '../domain/prompt.js';
import {languageTag} from '../domain/translations.js';
import {promptView} from './views/prompt.js';

function rejectField(field, message) {
  field.setAttribute('aria-invalid', 'true');
  field.focus();
  throw Error(message);
}

function readPrompt(form) {
  const invalid = [...form.elements].find(field => !field.validity.valid || (field.name === 'title' && !field.value.trim()));
  if (invalid) {
    const label = invalid.labels[0].textContent.trim();
    rejectField(invalid,`${label}: ${invalid.validationMessage || 'Enter an examination title.'}`);
  }
  const {title, count, duration, correct, incorrect, extra, language, translations, pdf} = form.elements;
  const original = languageTag(language.value.trim());
  if (language.value.trim() && !original) rejectField(language,'Use a language code such as en or hi.');
  const translated = translations.value.split(',').map(value => value.trim()).filter(Boolean).map(languageTag);
  if (translated.some(code => !code || code === (original || 'en')) ||
    new Set(translated).size !== translated.length || translated.length > 12) {
    rejectField(translations,'Enter up to 12 unique translation codes, each different from the original language.');
  }
  return {
    title:title.value.trim(), count:count.valueAsNumber, duration:duration.value === '' ? null : duration.valueAsNumber,
    correct:correct.valueAsNumber, incorrect:incorrect.valueAsNumber, extra:extra.value.trim(),
    language:original, translations:translated, pdf:pdf.checked
  };
}

export function mountPrompt(root, guard) {
  let values;
  root.addEventListener('input', ({target}) => {
    if (target.form?.id !== 'prompt-form' || !target.hasAttribute('aria-invalid')) return;
    target.removeAttribute('aria-invalid');
    clearNotice();
  });
  root.addEventListener('submit', event => {
    if (event.target.id !== 'prompt-form') return;
    event.preventDefault();
    guard(() => {
      values = readPrompt(event.target);
      root.querySelector('#prompt-output').value = makePrompt(values);
      root.querySelector('[data-action=copy-prompt]').disabled = false;
      notify('Prompt generated.');
    });
  });
  return {
    view: () => promptView(values),
    actions:{
      async 'copy-prompt'() {
        const output = root.querySelector('#prompt-output');
        try {
          await navigator.clipboard.writeText(output.value);
          notify('Prompt copied.');
        } catch {
          output.select();
          notify('Select and copy the prompt manually.');
        }
      },
      schema: () => downloadLink('exam.schema.json','exam.schema.json')
    }
  };
}
