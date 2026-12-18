import {canPractice} from '../domain/attempts.js';
import {filterNotebook, notebookTopics} from '../domain/notebook.js';
import {notebookList, notebookView} from './views/notebook.js';

export function mountNotebook({root, store, begin, refreshPractice, math}) {
  const filters = {term:'',exam:'',status:''};
  let lastDB, topics;

  function focusTopic({exam,topic}) {
    refreshTopics();
    filters.exam = exam;
    filters.term = topics.find(group => group.key === topic)?.label ?? topic;
    filters.status = '';
  }

  function refreshTopics() {
    if (lastDB === store.data) return;
    lastDB = store.data;
    topics = notebookTopics(lastDB);
    if (filters.exam && !topics.some(topic => topic.items.some(entry => entry.exam.id === filters.exam))) filters.exam = '';
  }

  function applyFilter({target}) {
    const field = target.id?.replace(/^notebook-/,'');
    if (!target.id?.startsWith('notebook-') || !Object.hasOwn(filters,field)) return;
    filters[field] = target.value;
    refreshTopics();
    root.querySelector('#notebook-list').innerHTML = notebookList(filterNotebook(topics,filters),store.data.attempts);
    math.render();
  }

  root.addEventListener('input', event => { if (event.target.id === 'notebook-term') applyFilter(event); });
  root.addEventListener('change', event => { if (event.target.id !== 'notebook-term') applyFilter(event); });

  return {
    view() {
      refreshTopics();
      return notebookView(topics,filterNotebook(topics,filters),store.data.attempts,filters);
    },
    focusTopic,
    async practice({exam,topic}, source, useNotebookFilters = true) {
      source.disabled = true;
      try {
        await refreshPractice(exam);
        if (!source.isConnected) return;
        refreshTopics();
        if (!canPractice(store.exam(exam))) {
          const list = root.querySelector('#notebook-list');
          if (list) {
            list.innerHTML = notebookList(filterNotebook(topics,filters),store.data.attempts);
            math.render();
          }
          throw Error('Practice is unavailable for this exam. You can still review your answers.');
        }
        const group = (useNotebookFilters ? filterNotebook(topics,filters) : topics).find(item => item.key === topic);
        const subset = group?.items.filter(entry => entry.exam.id === exam).map(entry => entry.question.id);
        if (!subset?.length) throw Error('There are no matching questions to practice.');
        await begin(exam,{subset,mode:'practice'});
      } catch (error) {
        if (source.isConnected) throw error;
      } finally { source.disabled = false; }
    }
  };
}
