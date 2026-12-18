import {api} from '../browser/api.js';
import {notify, confirmAction} from '../browser/components/feedback.js';
import {data, esc} from '../browser/components/html.js';
import {mountBankEditor} from './bank-editor.js';
import {difficulties} from './views/question-bank.js';
import {replaceOptions} from './views/workspace.js';

const endpoint = 'admin?questionBank=1';

export function mountQuestionBank({root,catalogue,editor,run}) {
  const find = id => root.querySelector('#bank-' + id);
  const search = find('search'), section = find('section'), topic = find('topic'), difficulty = find('difficulty');
  const source = find('source'), sourceQuestions = find('source-questions');
  const list = find('list');
  const selected = new Set();
  let bank, filtered = [], sourceExam;

  const questionEditor = mountBankEditor(find('question-form'),{run,async save(question, original) {
    if (original && JSON.stringify(bank.questions.find(item => item.id === original.id)) !== JSON.stringify(original)) {
      throw Error('This question changed. Reopen it before saving.');
    }
    await mutate({action:'saveBankQuestion',id:original?.id,question});
    notify('Question saved to the bank.');
  }});

  function fillSources() {
    const exams = catalogue.state?.exams ?? [];
    replaceOptions(source,[new Option('Choose an examination',''),...exams.map(exam => new Option(exam.title,exam.id))]);
    if (sourceExam && !exams.some(exam => exam.id === sourceExam.id && exam.revision === sourceExam.revision)) {
      sourceExam = null;
      source.value = '';
      sourceQuestions.replaceChildren();
    }
  }

  function syncSelection() {
    find('add').disabled = !selected.size;
    find('status').textContent = bank ?
      `${filtered.length} of ${bank.questions.length} questions · ${selected.size} selected` : '';
  }

  function render() {
    const questions = bank?.questions ?? [];
    const choices = key => [...new Set(questions.map(question => question[key]).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    replaceOptions(section,[new Option('All sections',''),...choices('section').map(value => new Option(value,value))]);
    replaceOptions(topic,[new Option('All topics',''),...choices('topic').map(value => new Option(value,value))]);
    replaceOptions(difficulty,[new Option('All difficulties',''),...difficulties.map(value => new Option(value,value))]);
    const term = search.value.trim().toLowerCase();
    filtered = questions.filter(question =>
      (!section.value || question.section === section.value) &&
      (!topic.value || question.topic === topic.value) &&
      (!difficulty.value || question.difficulty === difficulty.value) &&
      [question.question,question.section,question.topic].join(' ').toLowerCase().includes(term));
    list.innerHTML = filtered.map(question => `<article class="admin-row bank-row">
      <label class="check-label"><input type="checkbox" ${data('select-question',question.id)}${selected.has(question.id) ? ' checked' : ''}>
        <span dir="auto">${esc(question.question)}</span></label>
      <p class="muted">${[question.section,question.topic,question.difficulty,question.language].filter(Boolean).map(esc).join(' · ')}</p>
      <div class="actions"><button type="button" class="secondary" data-bank="edit" ${data('id',question.id)}>Edit question</button>
      <button type="button" class="danger" data-bank="delete" ${data('id',question.id)}>Delete question</button></div>
    </article>`).join('') || (bank ? '<p class="muted">No questions match.</p>' : '<p class="muted">Load the question bank to begin.</p>');
    syncSelection();
  }

  async function refresh() {
    bank = await api(endpoint);
    const available = new Set(bank.questions.map(question => question.id));
    for (const id of selected) if (!available.has(id)) selected.delete(id);
    fillSources();
    render();
  }

  function ensure() { return bank ? undefined : refresh(); }

  async function mutate(body) {
    await ensure();
    bank = await api(endpoint,{...body,bankRevision:bank.revision});
    render();
  }

  function showSourceQuestions(questions) {
    sourceQuestions.innerHTML = `<button type="button" class="secondary" data-bank="select-source">Select all source questions</button>
      <div class="bank-source-list">${questions.map(question => `<label class="check-label">
        <input type="checkbox" name="source-question" value="${esc(question.id)}"><span dir="auto">${esc(question.question)}</span>
      </label>`).join('')}</div>
      <button type="button" class="primary" data-bank="copy">Copy selected questions</button>`;
  }

  search.addEventListener('input',render);
  for (const filter of [section,topic,difficulty]) filter.addEventListener('change',render);
  list.addEventListener('change', ({target}) => {
    const id = target.dataset.selectQuestion;
    if (!id) return;
    if (target.checked) selected.add(id);
    else selected.delete(id);
    syncSelection();
  });
  source.addEventListener('change', () => {
    const id = source.value;
    sourceExam = null;
    sourceQuestions.replaceChildren();
    if (id) run(async () => {
      const {metadata,exam} = await catalogue.getExam(id);
      if (source.value !== id) return;
      sourceExam = metadata;
      showSourceQuestions(exam.questions);
    },{source,title:'Couldn’t load source questions'});
  });

  function clearSelection() {
    selected.clear();
    for (const control of list.querySelectorAll('input:checked')) control.checked = false;
    syncSelection();
  }

  const actions = {
    new: () => questionEditor.open(),
    refresh,
    edit: ({id}) => questionEditor.open(bank.questions.find(question => question.id === id)),
    async delete({id}) {
      if (!await confirmAction({
        title:'Delete bank question?',message:'This removes the reusable question from the bank. Copies in exams remain available.',
        label:'Delete question',destructive:true
      })) return;
      selected.delete(id);
      await mutate({action:'deleteBankQuestion',id});
      questionEditor.reset();
      search.focus();
      notify('Question deleted from the bank.');
    },
    'select-visible'() {
      for (const question of filtered) selected.add(question.id);
      for (const control of list.querySelectorAll('input')) control.checked = true;
      syncSelection();
    },
    clear:clearSelection,
    add() {
      const questions = bank.questions.filter(question => selected.has(question.id));
      editor.addQuestions(questions);
      clearSelection();
      notify(`Added ${questions.length} ${questions.length === 1 ? 'question' : 'questions'} to the exam editor.`);
    },
    'select-source'() {
      for (const control of sourceQuestions.querySelectorAll('input')) control.checked = true;
    },
    async copy() {
      if (!sourceExam) throw Error('Choose a source examination first.');
      const checked = [...sourceQuestions.querySelectorAll('input:checked')];
      if (!checked.length) throw Error('Choose questions to copy.');
      await mutate({action:'copyBankQuestions',examId:sourceExam.id,examRevision:sourceExam.revision,
        questionIds:checked.map(control => control.value)});
      for (const control of checked) control.checked = false;
      notify(`Copied ${checked.length} ${checked.length === 1 ? 'question' : 'questions'} to the bank.`);
    }
  };

  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-bank]');
    const action = button?.dataset.bank;
    if (Object.hasOwn(actions,action)) run(() => actions[action](button.dataset),{source:button});
  });

  return {
    ensure, fillSources, refresh,
    reset() {
      bank = sourceExam = null;
      selected.clear();
      search.value = section.value = topic.value = difficulty.value = source.value = '';
      sourceQuestions.replaceChildren();
      questionEditor.reset();
      fillSources();
      render();
    }
  };
}
