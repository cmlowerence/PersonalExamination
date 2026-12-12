import {clearNotice} from '../browser/components/feedback.js';

export function requireField(field, valid, message) {
  if (valid) return;
  field.setAttribute('aria-invalid', 'true');
  field.focus();
  throw Error(message);
}

export function clearValidationOnInput(form) {
  form.addEventListener('input', ({target}) => {
    if (!target.hasAttribute('aria-invalid')) return;
    target.removeAttribute('aria-invalid');
    clearNotice();
  });
}

export function resetValidatedForm(form) {
  const invalid = form.querySelectorAll('[aria-invalid=true]');
  form.reset();
  for (const field of invalid) field.removeAttribute('aria-invalid');
  if (invalid.length) clearNotice();
}

export function editorValidation(message, controls) {
  return {
    clear(field) {
      if (message.hidden || field && !field.hasAttribute('aria-invalid')) return;
      message.hidden = true;
      for (const control of controls) {
        control.removeAttribute('aria-invalid');
        const description = (control.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== message.id);
        if (description.length) control.setAttribute('aria-describedby', description.join(' '));
        else control.removeAttribute('aria-describedby');
      }
      clearNotice();
    },
    fail(field, error) {
      field.setAttribute('aria-invalid', 'true');
      const description = field.getAttribute('aria-describedby');
      field.setAttribute('aria-describedby', description ? description + ' ' + message.id : message.id);
      message.textContent = error.message;
      message.hidden = false;
      field.focus();
      throw error;
    }
  };
}
