import {formatMarks} from '../../domain/scoring.js';
import {esc} from './html.js';

export function markingHTML(marking) {
  if (!marking) return '';
  const range = (values, format) => values[0] === values[1] ? format(values[0]) :
    `${format(values[0])} to ${format(values[1])}`;
  const chip = (kind, icon, label, value = '') => `<span class="mark-chip ${kind}" title="${value ? `${label} ${value}` : label}">
    <span class="ui-icon" aria-hidden="true">${icon}</span><span class="compact-label">${label}</span>${value ? ` <span>${value}</span>` : ''}</span>`;
  const wrong = marking.incorrect[0] < 0 ? chip('negative', '×', 'Wrong', range(marking.incorrect, formatMarks)) : '';
  const skipped = marking.unattempted?.[0] < 0 ? chip('negative', '↷', 'Skip', range(marking.unattempted, formatMarks)) : '';
  return chip('positive', '✓', 'Correct', range(marking.correct, n => '+' + formatMarks(n))) +
    (wrong || skipped ? wrong + skipped : chip('neutral', '⊘', 'No negative marking'));
}

export const practiceBadge = '<span class="exam-badge practice-badge">Practice available</span>';

export function cardBannerHTML(banner) {
  if (!banner) return '';
  return `<span class="card-banner"${banner.length > 14 ? ' data-long' : ''} title="${esc(banner)}"><span class="card-banner-icon" aria-hidden="true">✦</span><span class="card-banner-label" dir="auto">${esc(banner)}</span></span>`;
}

export function examCardHTML({label, context, title, description, questions, duration, history, actions, badges = [], marking, practiceEnabled, banner}) {
  const time = duration === null ? 'Untimed' : `${duration} min`;
  return `<article class="panel exam-card" aria-label="${esc(title)}">
    ${cardBannerHTML(banner)}
    <div class="card-label"><span class="exam-type">${esc(label)}</span>${context ? `<span>${esc(context)}</span>` : ''}</div>
    <h3>${esc(title)}</h3>
    ${description ? `<p class="card-description">${esc(description)}</p>` : ''}
    <div class="card-bottom">
      <div class="card-facts">
        <span><i class="sheet-icon" aria-hidden="true"></i>${esc(questions)} ${questions === 1 ? 'question' : 'questions'}</span>
        <span><i class="clock-icon" aria-hidden="true"></i>${esc(time)}</span>
        <div class="card-badges">${badges.slice(0, 2).map(badge => `<span class="exam-badge">${esc(badge)}</span>`).join('')}</div>
        ${practiceEnabled ? practiceBadge : ''}
      </div>
      <div class="card-marking">${markingHTML(marking)}</div>
      ${history ? `<p class="card-history">${esc(history)}</p>` : ''}
      <div class="actions">${actions}</div>
    </div>
  </article>`;
}
