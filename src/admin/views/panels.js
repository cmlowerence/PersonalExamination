import {examTypes} from '../../domain/exam-types.js';
import {builderPanel} from './builder.js';
import {deductionField} from '../../browser/components/deduction-field.js';

const examTypeOptions = Object.entries(examTypes).map(([value,title]) => `<option value="${value}">${title}</option>`).join('');
const enablePractice = '<label class="check-label"><input name="practiceEnabled" type="checkbox"> Allow Practice mode</label>';

export function categoryPanel() {
  return `<section class="panel admin-pane" id="view-categories" role="tabpanel" aria-labelledby="tab-categories" tabindex="0" hidden>
  <h2>Categories</h2>
  <form id="category-form" novalidate>
    <label>Category name<input name="name" maxlength="100" required></label>
    <label>Parent category<select name="parentId"></select></label>
    <label>Sort order<input name="order" type="number" value="0" min="-10000" max="10000" required></label>
    <div class="actions">
      <button class="primary" type="submit">Save category</button>
      <button class="secondary" id="cancel-category" type="button">New category</button>
    </div>
  </form>
  <div id="categories" class="admin-list"></div>
</section>`;
}

export function editorPanel() {
  return `<section class="panel admin-pane" id="view-editor" role="tabpanel" aria-labelledby="tab-editor" tabindex="0" hidden>
  <h2 id="editor-title">New examination</h2>
  <form id="exam-form">
    <div class="form-grid">
      <label>Category<select name="categoryId" required></select></label>
      <label>Test type<select name="type">${examTypeOptions}</select></label>
    </div>
    <fieldset class="card-settings">
      <legend>Public card and attempt settings</legend>
      <div class="form-grid">
        <label>Badge 1<input name="badgeOne" maxlength="28"></label>
        <label>Badge 2<input name="badgeTwo" maxlength="28"></label>
        <label>Display order<input name="displayOrder" type="number" min="-10000" max="10000" value="0" required aria-describedby="order-description"></label>
      </div>
      <p id="order-description" class="muted">Lower numbers appear first in Recommended order. Marking labels are calculated from the exam JSON.</p>
      ${enablePractice}
      <p class="muted">Practice adds an untimed option to the start screen and enables topic drills in the mistake notebook.</p>
      <button id="save-card" class="secondary" type="button" hidden>Save card details</button>
    </fieldset>
    <fieldset class="card-settings">
      <legend>Card banner</legend>
      <p class="muted">Save banner applies the label to the card immediately.</p>
      <label>Banner text<input name="banner" maxlength="28" placeholder="No banner" dir="auto"></label>
      <div class="actions">
        <button id="new-banner" class="secondary" type="button">Use New label</button>
        <button id="clear-banner" class="secondary" type="button">Clear label</button>
        <button id="save-banner" class="primary" type="button" hidden>Save banner</button>
      </div>
      <details id="banner-preview"><summary>Card preview</summary><div id="banner-preview-card"></div></details>
    </fieldset>
    ${builderPanel()}
    <label>Upload JSON file<input id="exam-file" type="file" accept=".json,.txt,application/json"></label>
    <label>Examination JSON<textarea id="exam-json" rows="14" class="code" required spellcheck="false"></textarea></label>
    <p class="muted" id="exam-size"></p>
    <details class="draft-import" id="exam-figures">
      <summary>Question images</summary>
      <label>Question for images<select id="exam-figure-question"></select></label>
      <div id="exam-figure-fields"></div>
    </details>
    <details class="draft-import topic-settings">
      <summary>Notebook topics</summary>
      <label>Topic for untagged questions<input name="fallbackTopic" maxlength="100"></label>
      <p class="muted">Use each question's topic to group mistakes. Untagged questions use their section name.</p>
      <button id="fill-topics" class="secondary" type="button">Fill missing topics</button>
    </details>
    <fieldset class="card-settings">
      <legend>Default marking</legend>
      <div class="marking-fields">
        <label>Correct marks<input name="correctMarks" type="number" min="0.000001" max="100000" step="any" inputmode="decimal" required value="1"></label>
        ${deductionField('Incorrect deduction','wrongDeduction',0)}
        ${deductionField('Skipped deduction','skipDeduction',0)}
      </div>
      <p class="muted">Enter deduction amounts without a minus sign. These values fill the default marks and preserve question-level overrides.</p>
      <button id="apply-marking" class="secondary" type="button">Apply marking to JSON</button>
    </fieldset>
    <p id="exam-error" class="error" hidden></p>
    <div class="actions">
      <button id="preview" class="secondary" type="button">Validate &amp; preview</button>
      <button id="save-draft" class="secondary" type="button">Save draft</button>
      <button id="discard-draft" class="danger" type="button" hidden>Discard working draft</button>
      <button id="publish" class="primary" type="button">Publish exam</button>
    </div>
    <p class="muted">A working draft stays private until you publish it. Maximum request size is 3.5 MB.</p>
  </form>
  <div id="preview-output"></div>
</section>`;
}

export function examListPanel() {
  return `<section class="panel admin-pane" id="view-exams" role="tabpanel" aria-labelledby="tab-exams" tabindex="0">
  <h2>All examinations</h2>
  <details class="draft-import" id="draft-import">
    <summary>Import JSON files as drafts</summary>
    <form id="draft-import-form" novalidate>
      <div class="form-grid">
        <label>Draft category<select name="categoryId" required></select></label>
        <label>Draft test type<select name="type">${examTypeOptions}</select></label>
      </div>
      <label>Exam JSON files<input name="exams" type="file" accept=".json,.txt,application/json" multiple required></label>
      ${enablePractice}
      <p class="muted">Import up to 20 feeders per batch. Choose a combined file size under 3.5 MB.</p>
      <button class="primary" type="submit">Import drafts</button>
    </form>
  </details>
  <div class="catalogue-tools public-filters">
    <input id="exam-search" type="search" placeholder="Search exams" aria-label="Search exams">
    <select id="category-filter" aria-label="Filter by category"></select>
    <select id="status-filter" aria-label="Publication status">
      <option value="">All statuses</option>
      <option value="published">Published</option>
      <option value="draft">Drafts</option>
      <option value="working">Has working draft</option>
    </select>
  </div>
  <details class="draft-import" id="bulk-exams">
    <summary>Move selected exams</summary>
    <label>Destination category<select id="move-category"></select></label>
    <div class="actions">
      <button class="secondary" id="select-visible-exams" type="button">Select visible exams</button>
      <button class="secondary" id="clear-selected-exams" type="button">Clear selected exams</button>
      <button class="primary" id="move-exams" type="button" disabled>Review move</button>
    </div>
    <p id="exam-selection-status" class="muted" role="status">0 exams selected</p>
  </details>
  <div id="exams" class="admin-list"></div>
</section>`;
}

export function promptPanel() {
  return '<section class="admin-pane" id="view-prompt" role="tabpanel" aria-labelledby="tab-prompt" tabindex="0" hidden></section>';
}
