import {sectionCounts} from './builder.js';
import {element} from '../../browser/dom.js';
import {groupByTopic} from '../../domain/notebook.js';
import {examLanguages, questionText} from '../../domain/translations.js';
import {figuresHTML} from '../../browser/components/figures.js';
import {languageAttribute, languagePicker} from '../../browser/components/language-picker.js';
import {esc} from '../../browser/components/html.js';

export function answerPreview(exam, math) {
  const content = element('div',undefined,'admin-answer-preview');
  const questions = element('div');
  const languages = examLanguages(exam);
  const language = languages[0];
  if (languages.length > 1) content.insertAdjacentHTML('afterbegin',languagePicker(exam,language));
  function draw(requested) {
    math.clear(questions);
    questions.innerHTML = exam.questions.map((q,index) => {
      const wording = questionText(exam,q,requested);
      const {language, original, translation} = wording;
      const lang = languageAttribute(language);
      const passage = translation?.passage ?? q.passage;
      const translated = translation?.explanation;
      return `<section>
        ${passage ? `<p class="math passage" dir="auto"${lang}>${esc(passage)}</p>` : ''}
        ${figuresHTML(q,'passage',wording)}
        <h3 class="math" dir="auto"${lang}>${index+1}. ${esc(translation?.question ?? q.question)}</h3>
        ${figuresHTML(q,'question',wording)}
        ${q.options ? q.options.map(option => {
          const mark = q.correctAnswers.includes(option.id) ? '✓' : '○';
          const explanation = translation?.optionExplanations?.[option.id] ?? q.optionExplanations?.[option.id];
          return `<p class="math" dir="auto"${lang}>${mark} ${esc(translation?.options[option.id] ?? option.text)}</p>
            ${figuresHTML(q,'option',wording,option.id)}
            ${explanation ? `<p class="math muted" dir="auto"${languageAttribute(translation?.optionExplanations?.[option.id] ? language : original)}>${esc(explanation)}</p>` : ''}`;
        }).join('') : `<p>Correct value: ${esc(q.correctValue)}</p>`}
        <p class="math muted" dir="auto"${languageAttribute(translated ? language : original)}>${esc(translated ?? q.explanation)}</p>
        ${figuresHTML(q,'explanation',wording)}
      </section>`;
    }).join('');
    math.render();
  }
  content.append(questions);
  content.querySelector('select')?.addEventListener('change',event => draw(event.target.value));
  draw(language);
  return content;
}

export function examPreview(exam,math) {
  const box = element('div', undefined, 'preview-box');
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Examination answer preview');
  box.append(element('strong', `${exam.title} · ${exam.questions.length} questions`),
    element('p', `Marking: +${exam.marking.correct}, ${exam.marking.incorrect} wrong, ${exam.marking.unattempted} skipped`));
  if (exam.description) box.append(element('p',exam.description));
  const sectionCoverage = element('details');
  const sections = element('ul',undefined,'admin-topic-list');
  for (const [section,count] of sectionCounts(exam.questions)) {
    sections.append(element('li',`${section} · ${count} of ${exam.questions.length} (${(100 * count / exam.questions.length).toFixed(1)}%)`));
  }
  sectionCoverage.append(element('summary','Section coverage'),sections);
  box.append(sectionCoverage);
  const coverage = element('details');
  const list = element('ul',undefined,'admin-topic-list');
  const groups = groupByTopic(exam.questions,question => question);
  for (const {label,items} of groups) list.append(element('li',`${label} · ${items.length}`));
  const untagged = exam.questions.filter(q => !q.topic?.trim()).length;
  coverage.append(element('summary','Notebook topic coverage'),list);
  if (untagged) coverage.append(element('p',`Using section names for ${untagged} untagged ${untagged === 1 ? 'question' : 'questions'}.`,'muted'));
  box.append(coverage);
  box.append(answerPreview(exam,math));
  return box;
}

export function publicationReview(current, proposed, math) {
  const review = element('div',undefined,'publication-review');
  const summary = element('div',undefined,'publication-summary');
  function version(label, item) {
    const panel = element('section');
    panel.append(element('h3',label));
    if (!item) {
      panel.append(element('p','This exam has no public listing.'));
      return panel;
    }
    const {exam,practiceEnabled} = item;
    const duration = exam.durationMinutes === null ? 'Untimed' : `${exam.durationMinutes} minutes`;
    panel.append(element('strong',exam.title),element('p',`${duration} · ${exam.questions.length} questions`),
      element('p',`Marks: +${exam.marking.correct} correct · ${exam.marking.incorrect} incorrect · ${exam.marking.unattempted} skipped`),
      element('p',practiceEnabled ? 'Practice available' : 'Test only'));
    const overridden = exam.questions.filter(question => question.marking).length;
    if (overridden) panel.append(element('p',`${overridden} questions override the default marks.`));
    const sections = element('ul');
    for (const [name,count] of sectionCounts(exam.questions)) sections.append(element('li',`${name} · ${count}`));
    panel.append(sections);
    return panel;
  }
  summary.append(version('Current public exam',current),version('Proposed exam',proposed));
  const answers = element('details');
  answers.append(element('summary','Preview proposed answer key'),examPreview(proposed.exam,math));
  review.append(summary,answers);
  return review;
}
