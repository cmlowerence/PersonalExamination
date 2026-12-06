import {examTypes} from '../../domain/exam-types.js';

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
      <label>Test type<select name="type">
            ${Object.entries(examTypes).map(([value, title]) => `<option value="${value}">${title}</option>`).join('')}
    </select></label>
    </div>
    <fieldset class="card-settings">
      <legend>Public card</legend>
      <div class="form-grid">
        <label>Badge 1<input name="badgeOne" maxlength="28"></label>
        <label>Badge 2<input name="badgeTwo" maxlength="28"></label>
        <label>Display order<input name="displayOrder" type="number" min="-10000" max="10000" value="0" required aria-describedby="order-description"></label>
      </div>
      <p id="order-description" class="muted">Lower numbers appear first in Recommended order. Marking labels are calculated from the exam JSON.</p>
      <button id="save-card" class="secondary" type="button" hidden>Save card details</button>
    </fieldset>
    <label>Upload JSON file<input id="exam-file" type="file" accept=".json,.txt,application/json"></label>
    <label>Examination JSON<textarea id="exam-json" rows="14" class="code" required spellcheck="false"></textarea></label>
    <p id="exam-error" class="error" hidden></p>
    <div class="actions">
      <button id="preview" class="secondary" type="button">Validate &amp; preview</button>
      <button id="save-draft" class="secondary" type="button">Save draft</button>
      <button id="publish" class="primary" type="button">Publish exam</button>
    </div>
    <p class="muted">Saving an edited exam creates a new revision. Saving it as a draft removes it from public listings. Maximum request size is 3.5 MB.</p>
  </form>
  <div id="preview-output"></div>
</section>`;
}

export function examListPanel() {
  return `<section class="panel admin-pane" id="view-exams" role="tabpanel" aria-labelledby="tab-exams" tabindex="0">
  <h2>All examinations</h2>
  <div class="catalogue-tools">
    <input id="exam-search" type="search" placeholder="Search exams" aria-label="Search exams">
    <select id="status-filter" aria-label="Publication status">
      <option value="">All statuses</option>
      <option value="published">Published</option>
      <option value="draft">Drafts</option>
    </select>
  </div>
  <div id="exams" class="admin-list"></div>
</section>`;
}
