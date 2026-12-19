import {signedDeduction} from '../browser/components/deduction-field.js';
import {uid} from '../domain/attempts.js';
import {isNumericQuestion} from '../domain/exam-types.js';
import {validateBankQuestion} from '../domain/question-bank.js';
import {languageTag} from '../domain/translations.js';
import {bankQuestionForm, defaultChoices} from './views/question-bank.js';

const defaultMarking = {correct:1,incorrect:0,unattempted:0};

export function mountBankEditor(form, {run,save}) {
  let draft, original, translations = [];

  function render(focus) {
    form.hidden = !draft;
    form.innerHTML = draft ? bankQuestionForm(draft,!!original,translations) : '';
    if (focus) form.elements.namedItem(focus)?.focus();
  }

  const open = question => {
    original = question;
    draft = question ? structuredClone(question) : {
      id:'new',language:'en',type:'single_select',options:defaultChoices('single_select'),correctAnswers:[]
    };
    translations = Object.entries(question?.translations ?? {});
    render('section');
  };

  function read(forSave = false) {
    const fields = new FormData(form);
    const q = {id:draft.id};
    for (const name of ['section','question','explanation','topic','difficulty','language','passage','additionalInfo']) {
      const value = fields.get(name)?.trim();
      if (value || ['section','question','explanation','language'].includes(name)) q[name] = value;
    }
    const references = fields.get('references').split('\n').map(line => line.trim()).filter(Boolean);
    if (references.length) q.references = references;
    q.type = draft.type;
    if (fields.has('languageLocked')) q.languageLocked = true;
    if (draft.marking) {
      q.marking = {
        correct:form.elements.correct.valueAsNumber,
        incorrect:signedDeduction(form.elements.incorrect.valueAsNumber),
        unattempted:signedDeduction(form.elements.unattempted.valueAsNumber)
      };
    }
    if (isNumericQuestion(draft)) {
      q.correctValue = form.elements.correctValue.valueAsNumber;
      if (fields.get('tolerance')) q.tolerance = form.elements.tolerance.valueAsNumber;
      if (draft.type === 'integer' && draft.tolerance === 0) q.tolerance = 0;
    } else {
      q.options = draft.options.map(({id},index) => ({id,text:fields.get(`option-${index}`).trim()}));
      q.correctAnswers = fields.getAll('answer');
      const explanations = q.options.map(({id},index) => [id,fields.get(`explain-${index}`).trim()]).filter(([,value]) => value);
      if (explanations.length) q.optionExplanations = Object.fromEntries(explanations);
    }
    if (!draft.languageLocked) translations = translations.map(([,previous],index) => {
      const field = name => fields.get(`translation-${name}-${index}`)?.trim();
      const code = fields.get('lang-'+index).trim();
      const translated = {question:field('question')};
      const passage = field('passage') ?? previous.passage;
      if (passage) translated.passage = passage;
      if (field('explanation')) translated.explanation = field('explanation');
      if (field('info')) translated.additionalInfo = field('info');
      if (q.options) {
        translated.options = Object.fromEntries(q.options.map(({id},i) =>
          [id,fields.get(`translation-option-${index}-${i}`).trim()]));
        const details = q.options.map(({id},i) =>
          [id,fields.get(`translation-detail-${index}-${i}`).trim()]).filter(([,value]) => value);
        if (details.length) translated.optionExplanations = Object.fromEntries(details);
      }
      return [code,translated];
    });
    if (forSave && !q.languageLocked && translations.length) {
      const codes = translations.map(([code]) => languageTag(code));
      if (codes.some(code => !code) || new Set(codes).size !== codes.length) {
        throw Error('Enter a different valid language code for each translation.');
      }
      q.translations = Object.fromEntries(translations);
    }
    return q;
  }

  function reset() {
    draft = original = null;
    translations = [];
    render();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const question = validateBankQuestion(read(true));
      await save(question,original);
      reset();
      document.getElementById('bank-search').focus();
    },{source:event.submitter,title:'Couldn’t save the question'});
  });

  form.addEventListener('change', ({target}) => {
    if (!['type','languageLocked','override'].includes(target.name)) return;
    draft = read();
    if (target.name === 'type') {
      const next = target.value;
      const resetOptions = isNumericQuestion(draft) || next === 'true_false' || draft.type === 'true_false';
      draft.type = next;
      if (isNumericQuestion(draft)) {
        delete draft.options;
        delete draft.correctAnswers;
        delete draft.optionExplanations;
      } else if (resetOptions) {
        draft.options = defaultChoices(next);
        draft.correctAnswers = [];
        delete draft.optionExplanations;
      } else if (next !== 'multi_select') draft.correctAnswers = draft.correctAnswers.slice(0,1);
    }
    if (target.name === 'override') draft.marking = target.checked ? defaultMarking : undefined;
    render(target.name);
  });

  form.addEventListener('click', event => {
    const button = event.target.closest('button[data-bank]');
    if (!button) return;
    const action = button.dataset.bank;
    if (action === 'cancel') {
      reset();
      form.closest('section').querySelector('[data-bank=new]').focus();
      return;
    }
    draft = read();
    const index = Number(button.dataset.index);
    if (action === 'add-option') {
      draft.options.push({id:uid(),text:''});
      render(`option-${draft.options.length-1}`);
    } else if (action === 'remove-option') {
      const [removed] = draft.options.splice(index,1);
      draft.correctAnswers = draft.correctAnswers.filter(id => id !== removed.id);
      render(`option-${Math.min(index,draft.options.length-1)}`);
    } else if (action === 'add-translation') {
      const preferred = languageTag(draft.language) === 'hi' ? 'en' : 'hi';
      const code = translations.some(([language]) => languageTag(language) === preferred) ? '' : preferred;
      translations.push([code,{question:'',options:{}}]);
      render(`lang-${translations.length-1}`);
    } else if (action === 'remove-translation') {
      translations.splice(index,1);
      render('language');
    }
  });

  return {open,reset,remove(id) { if (original?.id === id) reset(); }};
}
