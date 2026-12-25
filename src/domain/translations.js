import {validateFigureText} from './figures.js';
import {check, isObject, isText} from './validation.js';

// Use canonical language tags so a saved preference matches the same translation on reload.
export function languageTag(value) {
  if (typeof value !== 'string' || !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(value)) return null;
  try { return Intl.getCanonicalLocales(value)[0]; }
  catch { return null; }
}

export function validateLanguage(q, examLanguage, path) {
  if (q.language !== undefined) check(languageTag(q.language), path+'.language', 'use a language code such as en, hi or en-GB');
  if (q.languageLocked !== undefined) check(typeof q.languageLocked === 'boolean', path+'.languageLocked', 'expected boolean');
  if (q.translations === undefined) return;
  const field = path+'.translations';
  check(isObject(q.translations), field, 'expected translations keyed by language code');
  check(Object.keys(q.translations).length <= 12, field, 'use up to 12 translations');
  const languages = new Set([languageTag(q.language) || examLanguage]);
  const optionIds = q.options?.map(option => option.id) || [];
  for (const [language, translation] of Object.entries(q.translations)) {
    const key = languageTag(language);
    const entry = field+'.'+language;
    check(key && !languages.has(key), entry, 'use a distinct language code');
    languages.add(key);
    check(!q.languageLocked, entry, 'remove translations from language-locked questions');
    check(isObject(translation) && isText(translation.question), entry+'.question', 'required');
    if (isText(q.passage)) check(isText(translation.passage), entry+'.passage', 'translate the question passage');
    for (const field of ['passage','explanation','additionalInfo']) check(translation[field] === undefined || typeof translation[field] === 'string', entry+'.'+field, 'expected text');
    if (optionIds.length) {
      const options = translation.options;
      check(isObject(options) && Object.keys(options).length === optionIds.length &&
        optionIds.every(id => Object.hasOwn(options, id) && isText(options[id])),
      entry+'.options', 'translate every option using its original ID');
    } else {
      check(translation.options === undefined, entry+'.options', 'numeric questions have no options');
    }
    validateFigureText(q,translation.figureText,entry+'.figureText');
    if (translation.optionExplanations !== undefined) {
      check(isObject(translation.optionExplanations), entry+'.optionExplanations', 'expected object');
      for (const [option, explanation] of Object.entries(translation.optionExplanations)) {
        check(optionIds.includes(option) && isText(explanation), entry+'.optionExplanations', 'unknown option or empty explanation');
      }
    }
  }
}

export function examLanguages(exam) {
  const base = languageTag(exam.language) || 'en';
  const languages = new Set([base]);
  for (const q of exam.questions) {
    const translated = Object.keys(q.translations || {});
    if (!translated.length) continue;
    languages.add(languageTag(q.language) || base);
    for (const code of translated) languages.add(languageTag(code));
  }
  return [...languages];
}

export function questionText(exam, question, requested) {
  const original = languageTag(question.language) || languageTag(exam.language);
  const key = question.languageLocked ? undefined :
    Object.keys(question.translations || {}).find(key => languageTag(key) === requested);
  const translation = key ? question.translations[key] : undefined;
  return {language: translation ? requested : original, original, translation};
}
