import {data, esc} from '../../browser/components/html.js';

export function builderPanel() {
  return `<details class="draft-import" id="exam-builder">
    <summary>Exam builder</summary>
    <div class="form-grid">
      <label>Exam title<input id="builder-title" maxlength="300"></label>
      <label>Duration in minutes<input id="builder-duration" type="number" min="0.01" max="1440" step="any" placeholder="Untimed"></label>
      <label>Default language<input id="builder-language" placeholder="en"></label>
    </div>
    <label>Description<textarea id="builder-description" rows="2" maxlength="4000"></textarea></label>
    <button id="open-question-bank" class="secondary" type="button">Add from question bank</button>
    <div id="builder-questions"></div>
  </details>`;
}

export function sectionCounts(questions) {
  const counts = new Map();
  for (const question of questions) {
    const section = question?.section || 'Unassigned';
    counts.set(section,(counts.get(section) || 0) + 1);
  }
  return counts;
}

export function sectionCoverage(questions) {
  return [...sectionCounts(questions)].map(([section,count]) =>
    `<li>${esc(section)} · ${count} of ${questions.length} (${(100 * count / questions.length).toFixed(1)}%)</li>`).join('');
}

export function builderQuestions(questions) {
  if (!questions.length) return '<p class="muted">Add questions from the bank or upload an exam JSON file.</p>';
  return `<h3>Section coverage</h3><ul class="admin-topic-list">${sectionCoverage(questions)}</ul>
    <h3>Question order</h3>
    <ol class="builder-order">${questions.map((question,index) => `<li>
      <p dir="auto">${esc(question?.question)}</p>
      <div class="actions">
        <button type="button" class="secondary" data-move="-1" ${data('index',index)} aria-label="Move question ${index + 1} up"${index === 0 ? ' disabled' : ''}>↑</button>
        <button type="button" class="secondary" data-move="1" ${data('index',index)} aria-label="Move question ${index + 1} down"${index === questions.length - 1 ? ' disabled' : ''}>↓</button>
        <button type="button" class="secondary" data-remove-question ${data('index',index)} aria-label="Remove question ${index + 1}">Remove</button>
      </div></li>`).join('')}</ol>`;
}
