import {figureEditorHTML} from '../figures.js';
import {esc} from '../../browser/components/html.js';
import {deductionField} from '../../browser/components/deduction-field.js';
import {isNumericQuestion, questionTypes} from '../../domain/exam-types.js';

export const difficulties = ['easy','moderate','hard'];
const types = ['Single answer','Multiple answers','True or false','Number','Integer','Assertion and reason'];
const attr = value => esc(value);
const input = (label,name,value,attributes = '') =>
  `<label>${label}<input name="${name}" value="${attr(value)}" ${attributes}></label>`;
const text = (label,name,value,required = false) =>
  `<label>${label}<textarea name="${name}" rows="2"${required ? ' required' : ''}>${esc(value)}</textarea></label>`;
const select = (label,name,choices,current) =>
  `<label>${label}<select name="${name}">${choices.map(([value,title]) =>
    `<option value="${attr(value)}"${value === current ? ' selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`;
const control = (label,action,attrs = '',primary = false) =>
  `<button type="button" class="${primary ? 'primary' : 'secondary'}" data-bank="${action}" ${attrs}>${label}</button>`;

export function bankPanel() {
  return `<section class="panel admin-pane" id="view-bank" role="tabpanel" aria-labelledby="tab-bank" tabindex="0" hidden>
    <h2>Question bank</h2>
    <p id="bank-size" class="muted"></p>
    <div class="actions">${control('New question','new','',true)}${control('Refresh bank','refresh')}</div>
    <form id="bank-question-form" hidden></form>
    <details class="draft-import">
      <summary>Copy questions from an exam</summary>
      <label>Source examination<select id="bank-source"><option value="">Choose an examination</option></select></label>
      <div id="bank-source-questions"></div>
    </details>
    <div class="form-grid">
      <label>Search questions<input id="bank-search" type="search"></label>
      <label>Section<select id="bank-section"></select></label>
      <label>Topic<select id="bank-topic"></select></label>
      <label>Difficulty<select id="bank-difficulty"></select></label>
    </div>
    <div class="actions">${control('Select visible','select-visible')}${control('Clear selection','clear')}
      ${control('Add selected to exam editor','add','id="bank-add" disabled',true)}</div>
    <details class="draft-import" id="bank-maintenance">
      <summary>Maintain bank questions</summary>
      <div class="form-grid">
        <label>Field to change<select id="bank-tag-field">
          <option value="section">Section</option><option value="topic">Topic</option><option value="difficulty">Difficulty</option>
        </select></label>
        <div id="bank-tag-value"></div>
      </div>
      <div class="actions">${control('Review label change','tag','id="bank-tag" disabled')}
        ${control('Find exact duplicates','find-duplicates')}</div>
      <div id="bank-duplicates"></div>
    </details>
    <p id="bank-status" role="status" class="muted"></p>
    <div class="admin-list" id="bank-list"></div>
  </section>`;
}

export function defaultChoices(type) {
  return type === 'true_false' ? [{id:'true',text:'True'},{id:'false',text:'False'}] :
    [{id:'a',text:''},{id:'b',text:''}];
}

function optionsEditor(q) {
  if (isNumericQuestion(q)) {
    return `<div class="form-grid">
      ${input('Correct value','correctValue',q.correctValue,`type="number" step="${q.type === 'integer' ? 1 : 'any'}" required`)}
      ${q.type === 'numeric' ? input('Tolerance','tolerance',q.tolerance,'type="number" min="0" step="any"') : ''}
    </div>`;
  }
  const multiple = q.type === 'multi_select';
  const fixed = q.type === 'true_false';
  return `<fieldset class="card-settings"><legend>${multiple ? 'Options and correct answers' : 'Options and correct answer'}</legend>
    ${q.options.map((option,index) => `<div class="bank-option">
      ${input(`Option ${index + 1}`,`option-${index}`,option.text,'required')}
      <label class="check-label"><input type="${multiple ? 'checkbox' : 'radio'}" name="answer" value="${attr(option.id)}"
        ${q.correctAnswers.includes(option.id) ? 'checked' : ''}> Option ${index + 1} is correct</label>
      ${text(`Option ${index + 1} explanation`,`explain-${index}`,q.optionExplanations?.[option.id])}
      ${!fixed && q.options.length > 2 ? control('Remove option','remove-option',`data-index="${index}"`) : ''}
    </div>`).join('')}
    ${!fixed && q.options.length < 10 ? control('Add option','add-option') : ''}
  </fieldset>`;
}

function translationEditor(q, translations) {
  if (q.languageLocked) return '';
  return `<fieldset class="card-settings"><legend>Translations</legend>
    ${translations.map(([language,t],index) => `<details class="draft-import" open>
      <summary>Translation ${index + 1}</summary>
      ${input('Translation language','lang-'+index,language,'required placeholder="hi"')}
      ${text('Translated question','translation-question-'+index,t.question,true)}
      ${text('Translated passage','translation-passage-'+index,t.passage)}
      ${text('Translated explanation','translation-explanation-'+index,t.explanation)}
      ${(q.options || []).map((option,i) =>
        text(`Translated option ${i+1}`,`translation-option-${index}-${i}`,t.options?.[option.id],true) +
        text(`Translated option ${i+1} explanation`,`translation-detail-${index}-${i}`,t.optionExplanations?.[option.id])
      ).join('')}
      ${text('Translated additional information','translation-info-'+index,t.additionalInfo)}
      ${control('Remove translation','remove-translation',`data-index="${index}"`)}
    </details>`).join('')}
    ${translations.length < 12 ? control('Add translation','add-translation') : ''}
  </fieldset>`;
}

export function bankQuestionForm(q, editing, translations) {
  return `<h3>${editing ? 'Edit bank question' : 'New bank question'}</h3>
    <div class="form-grid">
      ${input('Section','section',q.section,'required')}
      ${input('Topic','topic',q.topic)}
      ${select('Difficulty','difficulty',[['','Unspecified'],...difficulties.map(value => [value,value])],q.difficulty || '')}
      ${select('Question type','type',questionTypes.map((value,i) => [value,types[i]]),q.type)}
      ${input('Original language','language',q.language,'required placeholder="en"')}
    </div>
    <label class="check-label"><input type="checkbox" name="languageLocked"${q.languageLocked ? ' checked' : ''}> Lock original language</label>
    ${text('Question','question',q.question,true)}
    ${text('Reading passage','passage',q.passage)}
    ${optionsEditor(q)}
    ${text('Answer explanation','explanation',q.explanation,true)}
    <details class="draft-import" data-bank-figures>
      <summary>Question images</summary>
      ${figureEditorHTML(q,q.languageLocked ? [] : translations)}
    </details>
    <details class="draft-import">
      <summary>Additional information and references</summary>
      ${text('Additional information','additionalInfo',q.additionalInfo)}
      ${text('References (one per line)','references',q.references?.join('\n'))}
    </details>
    ${translationEditor(q,translations)}
    <fieldset class="card-settings"><legend>Marking</legend>
      <label class="check-label"><input type="checkbox" name="override"${q.marking ? ' checked' : ''}> Override exam marking for this question</label>
      ${q.marking ? `<div class="marking-fields">
        ${input('Correct marks','correct',q.marking.correct,'type="number" min="0.000001" max="100000" step="any" inputmode="decimal" required')}
        ${deductionField('Incorrect deduction','incorrect',q.marking.incorrect || 0)}
        ${deductionField('Skipped deduction','unattempted',q.marking.unattempted || 0)}
      </div>` : ''}
    </fieldset>
    <div class="actions"><button class="primary" type="submit">Save question</button>
      ${control('Preview question','preview')}${control('Cancel','cancel')}</div>
    <div data-bank-preview></div>`;
}
