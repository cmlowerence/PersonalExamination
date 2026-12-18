import {mountTabs} from '../browser/components/tabs.js';
import {downloadJSON} from '../browser/files.js';
import {score} from '../domain/scoring.js';
import {printExam} from './print.js';
import {resultsView} from './views/results.js';

export function mountReviews({root, store, render, navigate, math}) {
  let tab, filter, language, selectTab;
  function reset() {
    tab = 'performance-tab';
    filter = 'all';
    language = undefined;
  }
  reset();

  function applyFilter() {
    let visible = 0;
    for (const card of root.querySelectorAll('.review-card')) {
      card.hidden = !(filter === 'all' || (filter === 'flagged' ? card.dataset.flag === 'true' : card.dataset.status === filter));
      if (!card.hidden) visible++;
    }
    root.querySelector('#empty-review').hidden = visible > 0;
  }

  root.addEventListener('change', ({target}) => {
    if (target.id === 'review-filter') {
      filter = target.value;
      applyFilter();
      math.render();
    }
    if (target.id === 'review-language') {
      language = target.value;
      render();
      root.querySelector('#review-language')?.focus({preventScroll:true});
    }
  });

  async function print({exam,attempt}, source, answerKey) {
    const selected = attempt ? store.attempt(attempt) : null;
    await math.ready();
    if (!source.isConnected) return;
    await printExam(store.exam(exam), {attempt:selected, language:selected ? language || selected.language : undefined, answerKey});
  }

  return {
    reset,
    view(attempt) { return resultsView(store.exam(attempt.examId),attempt,{tab,filter,language}); },
    bind() {
      selectTab = mountTabs(root.querySelector('#result-tabs'), id => { tab = id; math.render(); });
      applyFilter();
    },
    actions:{
      review: ({attempt}) => navigate('results',attempt),
      async 'review-question'({attempt,question}) {
        await navigate('results',attempt);
        selectTab('answers-tab');
        document.getElementById(`review-${question}`)?.focus();
      },
      'question-paper': (props,source) => print(props,source,false),
      'answer-key': (props,source) => print(props,source,true),
      'export-result'({attempt}) {
        const a = store.attempt(attempt), exam = store.exam(a.examId);
        downloadJSON(`${exam.id}-result-${a.id}.json`, {examId:exam.id, title:exam.title, attempt:a, result:score(exam,a)});
      }
    }
  };
}
