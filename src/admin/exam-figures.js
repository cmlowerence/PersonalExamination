import {attachFigureActions, figureEditorHTML, focusFigure, readFigures, readFigureText} from './figures.js';
import {replaceOptions} from './views/workspace.js';

export function mountExamFigures(root, {readDraft,writeDraft,run,math}) {
  const picker = root.querySelector('#exam-figure-question');
  const fields = root.querySelector('#exam-figure-fields');
  let editingExam;

  function draw(q) {
    math.clear(fields);
    fields.innerHTML = q ? figureEditorHTML(q) : '<p class="muted">Load an exam with questions to attach images.</p>';
    math.render();
  }

  function refresh(exam) {
    if (!root.open) return;
    const questions = (exam?.questions ?? []).filter(q => q?.id && typeof q.question === 'string');
    replaceOptions(picker,questions.map((q,index) => new Option(`${index+1}. ${q.question.slice(0,72)}`,q.id)));
    picker.disabled = !questions.length;
    draw(questions.find(q => q.id === picker.value));
  }

  function read() {
    editingExam = readDraft();
    const q = editingExam.questions.find(q => q?.id === picker.value);
    if (!q) return;
    const figures = readFigures(fields,q.figures);
    if (figures.length) q.figures = figures;
    else delete q.figures;
    for (const [index,t] of Object.values(q.translations ?? {}).entries()) {
      const text = readFigureText(fields,figures,index);
      if (text) t.figureText = text;
      else delete t.figureText;
    }
    return q;
  }

  root.addEventListener('toggle',() => {
    if (!root.open) return;
    try { refresh(readDraft()); }
    catch { refresh(); }
  });
  picker.addEventListener('change',() => {
    try { draw(readDraft().questions.find(q => q?.id === picker.value)); }
    catch { refresh(); }
  });
  fields.addEventListener('change',({target}) => {
    if (target.dataset.figureField === undefined) return;
    run(() => {
      if (!read()) return;
      writeDraft(editingExam);
      const row = target.closest('[data-figure-row]');
      const field = target.dataset.figureField;
      if (field === 'alt') row.querySelector('img').alt = target.value.trim();
    },{source:target,title:'Couldn’t update the figure'});
  });
  attachFigureActions(fields,{
    run,read,
    write(q,index) {
      writeDraft(editingExam);
      draw(q);
      focusFigure(fields,index);
    }
  });

  return {
    refresh,
    reset() {
      root.open = false;
      picker.replaceChildren();
      math.clear(fields);
      fields.replaceChildren();
      editingExam = null;
    }
  };
}
