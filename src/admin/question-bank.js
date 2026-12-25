import {jsonBytes} from '../domain/admin-records.js';
import {api} from '../browser/api.js';
import {notify, confirmAction} from '../browser/components/feedback.js';
import {data, esc} from '../browser/components/html.js';
import {BANK_CAPACITY, duplicateGroups} from '../domain/question-bank.js';
import {mountBankEditor} from './bank-editor.js';
import {difficulties} from './views/question-bank.js';
import {replaceOptions} from './views/workspace.js';

const endpoint = 'admin?questionBank=1';

export function mountQuestionBank({root,catalogue,editor,run,math}) {
  const find = id => root.querySelector('#bank-' + id);
  const search = find('search'), section = find('section'), topic = find('topic'), difficulty = find('difficulty');
  const source = find('source'), sourceQuestions = find('source-questions');
  const list = find('list'), tagField = find('tag-field'), duplicates = find('duplicates');
  const selected = new Set();
  let bank, filtered = [], sourceExam, stale;

  const questionEditor = mountBankEditor(find('question-form'),{run,math,async save(question, original) {
    await ensure();
    if (original && JSON.stringify(bank.questions.find(item => item.id === original.id)) !== JSON.stringify(original)) {
      throw Error('This question changed. Reopen it before saving.');
    }
    const saved = {...question,id:original?.id ?? '0'.repeat(32)};
    const questions = original ? bank.questions.map(item => item.id === saved.id ? saved : item) : [...bank.questions,saved];
    if (jsonBytes({revision:bank.revision + 1,questions}) > BANK_CAPACITY) {
      throw Error('Saving this question would exceed the 3.5 MB question bank limit. Use smaller images or remove unused questions.');
    }
    await mutate({action:'saveBankQuestion',id:original?.id,question});
    notify('Question saved to the bank.');
  }});

  function fillSources() {
    const exams = catalogue.state?.exams ?? [];
    replaceOptions(source,[new Option('Choose an examination',''),...exams.flatMap(exam => [
      new Option(exam.title,exam.id),
      ...(exam.draft ? [new Option(`${exam.draft.title} (working draft)`,exam.id + ':draft')] : [])
    ])]);
    if (sourceExam && (!source.value || !exams.some(exam => exam.id === sourceExam.id &&
      (exam.revision === sourceExam.revision || exam.draft?.revision === sourceExam.revision)))) {
      sourceExam = null;
      source.value = '';
      sourceQuestions.replaceChildren();
    }
  }

  function syncSelection() {
    find('add').disabled = !selected.size;
    find('tag').disabled = !selected.size;
    find('status').textContent = bank ?
      `${filtered.length} of ${bank.questions.length} questions · ${selected.size} selected` : '';
  }

  function render() {
    const questions = bank?.questions ?? [];
    find('size').textContent = bank ? `${(jsonBytes({revision:bank.revision,questions}) / 1_000_000).toFixed(2)} of 3.5 MB used` : '';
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
    stale = false;
    const available = new Set(bank.questions.map(question => question.id));
    for (const id of selected) if (!available.has(id)) selected.delete(id);
    fillSources();
    duplicates.replaceChildren();
    render();
  }

  function ensure() { return bank && !stale ? undefined : refresh(); }

  async function mutate(body) {
    await ensure();
    bank = await api(endpoint,{...body,bankRevision:bank.revision});
    duplicates.replaceChildren();
    render();
    return bank;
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
    const selection = source.value;
    const [id,version] = selection.split(':');
    sourceExam = null;
    sourceQuestions.replaceChildren();
    if (id) run(async () => {
      const {metadata,exam} = await catalogue.getExam(id,version);
      if (source.value !== selection) return;
      sourceExam = metadata;
      showSourceQuestions(exam.questions);
    },{source,title:'Couldn’t load source questions'});
  });

  function clearSelection() {
    selected.clear();
    for (const control of list.querySelectorAll('input:checked')) control.checked = false;
    syncSelection();
  }

  function renderTagValue() {
    const field = tagField.value;
    find('tag-value').innerHTML = field === 'difficulty' ?
      `<label>New difficulty<select id="bank-tag-input"><option value="">Clear difficulty</option>${difficulties.map(value => `<option value="${value}">${value}</option>`).join('')}</select></label>` :
      `<label>New ${field}<input id="bank-tag-input"${field === 'topic' ? ' placeholder="Blank clears the topic"' : ''}></label>`;
  }
  tagField.addEventListener('change',renderTagValue);
  renderTagValue();

  function showDuplicates() {
    const groups = duplicateGroups(bank.questions);
    if (!groups.length) {
      duplicates.innerHTML = '<p role="status">No exact duplicates found.</p>';
      return;
    }
    const count = groups.reduce((sum,group) => sum + group.length - 1,0);
    duplicates.innerHTML = `<p role="status">${count} duplicates in ${groups.length} groups</p>
      <ul class="admin-topic-list">${groups.map(group => `<li><strong>${esc(group[0].question)}</strong>
        <div class="muted">Keep ${esc(group[0].id)} · Remove ${group.length - 1}</div></li>`).join('')}</ul>
      <button class="danger" type="button" data-bank="remove-duplicates">Review duplicate removal</button>`;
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
      questionEditor.remove(id);
      search.focus();
      notify('Question deleted from the bank.');
    },
    'select-visible'() {
      for (const question of filtered) selected.add(question.id);
      for (const control of list.querySelectorAll('input')) control.checked = true;
      syncSelection();
    },
    clear:clearSelection,
    async tag() {
      const ids = [...selected];
      const field = tagField.value, value = find('tag-input').value.trim();
      if (field === 'section' && !value) throw Error('Enter the new section name.');
      if (!await confirmAction({
        title:'Change labels on selected questions?',
        message:value ? `Set ${field} to “${value}” on ${ids.length} questions.` : `Clear ${field} on ${ids.length} questions.`,
        label:'Apply label change'
      })) return;
      await mutate({action:'bulkTagBankQuestions',ids,field,value});
      clearSelection();
      search.focus();
      notify(`Updated ${ids.length} bank questions.`);
    },
    async 'find-duplicates'() { await ensure(); showDuplicates(); },
    async 'remove-duplicates'() {
      const ids = duplicateGroups(bank.questions).flatMap(group => group.slice(1).map(question => question.id));
      if (!ids.length || !await confirmAction({
        title:'Remove exact duplicates?',
        message:`Remove ${ids.length} bank questions. The first entry in each group will be kept.`,
        label:'Remove duplicates',destructive:true
      })) return;
      await mutate({action:'removeBankDuplicates'});
      for (const id of ids) {
        selected.delete(id);
        questionEditor.remove(id);
      }
      syncSelection();
      find('maintenance').querySelector('summary').focus();
      notify(`Removed ${ids.length} duplicate questions.`);
    },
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
      const {added,skipped} = await mutate({action:'copyBankQuestions',examId:sourceExam.id,examRevision:sourceExam.revision,
        questionIds:checked.map(control => control.value)});
      for (const control of checked) control.checked = false;
      notify(`Copied ${added} to the bank. Skipped ${skipped} exact duplicates.`);
    }
  };

  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-bank]');
    const action = button?.dataset.bank;
    if (Object.hasOwn(actions,action)) run(() => actions[action](button.dataset),{source:button});
  });

  return {
    ensure, fillSources, refresh,
    invalidate() { stale = true; },
    reset() {
      bank = sourceExam = null;
      selected.clear();
      search.value = section.value = topic.value = difficulty.value = source.value = '';
      sourceQuestions.replaceChildren();
      duplicates.replaceChildren();
      find('maintenance').open = false;
      tagField.value = 'section';
      renderTagValue();
      questionEditor.reset();
      fillSources();
      render();
    }
  };
}
