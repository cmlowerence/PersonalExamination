import {uid} from '../domain/attempts.js';
import {figureBytes} from '../domain/figures.js';
import {figureHTML} from '../browser/components/figures.js';
import {esc} from '../browser/components/html.js';
import {prepareFigureFile} from '../browser/image-upload.js';

const fileAccept = 'image/png,image/jpeg,image/webp';
const get = (root, name) => root.querySelector(`[data-figure-field="${name}"]`).value;

function placementOptions(q, figure) {
  const placements = [['question','Question prompt'],['passage','Passage'],['explanation','Explanation'],
    ...(q.options ?? []).map((option,index) => ['option:' + option.id,`Option ${index+1}`])];
  const current = figure.placement === 'option' ? 'option:' + figure.optionId : figure.placement;
  return placements.map(([value,label]) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${label}</option>`).join('');
}

export function figureEditorHTML(q, translations = Object.entries(q.translations ?? {})) {
  const figures = q.figures ?? [];
  return `<div class="figure-editor" data-figure-editor>
    <label>Add question image<input type="file" accept="${fileAccept}" data-figure-file="add"></label>
    ${figures.map((figure,index) => `<fieldset class="card-settings" data-figure-row>
      <legend>Figure ${index+1}</legend>
      ${figureHTML(figure)}
      <p class="muted">${Math.ceil(figureBytes(figure) / 1024)} KiB</p>
      <label>Placement<select data-figure-field="placement">${placementOptions(q,figure)}</select></label>
      <label>Alt text<input type="text" data-figure-field="alt" value="${esc(figure.alt)}"></label>
      <label>Caption<input type="text" data-figure-field="caption" value="${esc(figure.caption)}"></label>
      ${translations.map(([code,t],i) => `<details class="draft-import"><summary>Figure text · ${esc(code || `Translation ${i+1}`)}</summary>
        <label>Translated alt text<input data-figure-field="alt-${i}" value="${esc(t.figureText?.[figure.id]?.alt)}"></label>
        <label>Translated caption<input data-figure-field="caption-${i}" value="${esc(t.figureText?.[figure.id]?.caption)}"></label>
      </details>`).join('')}
      <label>Replace image<input type="file" accept="${fileAccept}" data-figure-file="${index}"></label>
      <button type="button" class="danger" data-remove-figure="${index}">Remove figure ${index+1}</button>
    </fieldset>`).join('')}
  </div>`;
}

export function readFigures(root, previous = []) {
  return [...root.querySelectorAll('[data-figure-row]')].map((row,index) => {
    const {optionId:oldOption,caption:oldCaption,...figure} = previous[index];
    const [placement,optionId] = get(row,'placement').split(':');
    const caption = get(row,'caption').trim();
    return {...figure,placement,alt:get(row,'alt').trim(),...(caption ? {caption} : {}),...(optionId ? {optionId} : {})};
  });
}

export function readFigureText(root, figures, languageIndex) {
  const entries = [...root.querySelectorAll('[data-figure-row]')].map((row,index) => {
    const alt = get(row,`alt-${languageIndex}`).trim(), caption = get(row,`caption-${languageIndex}`).trim();
    const item = {...(alt ? {alt} : {}),...(caption ? {caption} : {})};
    return [figures[index].id,item];
  });
  const present = entries.filter(([,item]) => Object.keys(item).length);
  return present.length ? Object.fromEntries(present) : undefined;
}

export function attachFigureActions(root, {read,write,run}) {
  root.addEventListener('change',({target}) => {
    if (target.dataset.figureFile === undefined || !target.files[0]) return;
    const file = target.files[0];
    const index = target.dataset.figureFile;
    target.value = '';
    run(async () => {
      const image = await prepareFigureFile(file);
      if (!target.isConnected) return;
      const q = read();
      if (!q) return;
      q.figures ??= [];
      if (index === 'add') q.figures.push({id:uid(),placement:'question',alt:'',...image});
      else Object.assign(q.figures[Number(index)],image);
      write(q,Number(index === 'add' ? q.figures.length - 1 : index));
    },{source:target,title:'Couldn’t attach the image'});
  });
  root.addEventListener('click',event => {
    const button = event.target.closest('[data-remove-figure]');
    if (!button) return;
    run(() => {
      const q = read();
      if (!q) return;
      const index = Number(button.dataset.removeFigure);
      const [figure] = q.figures.splice(index,1);
      for (const translation of Object.values(q.translations ?? {})) {
        if (!translation.figureText) continue;
        delete translation.figureText[figure.id];
        if (!Object.keys(translation.figureText).length) delete translation.figureText;
      }
      if (!q.figures.length) delete q.figures;
      write(q,Math.min(index,(q.figures?.length ?? 0) - 1));
    },{source:button,title:'Couldn’t remove the figure'});
  });
}

export function focusFigure(root,index) {
  const row = root.querySelectorAll('[data-figure-row]')[index];
  (row?.querySelector('[data-figure-field=alt]') || root.querySelector('[data-figure-file=add]'))?.focus();
}
