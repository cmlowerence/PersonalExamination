import {assertDecodableFigures} from '../browser/components/figures.js';
import {api} from '../browser/api.js';
import {confirmAction, notify} from '../browser/components/feedback.js';
import {quantity} from '../browser/format.js';
import {esc} from '../browser/components/html.js';
import {parseJSON} from '../domain/exams.js';
import {readAdminBackup, recoveryBankBatches, recoveryPlan} from '../domain/admin-backup.js';

const bankEndpoint = 'admin?questionBank=1';

export function recoveryPanel() {
  return `<section class="panel admin-pane" id="view-recovery" role="tabpanel" aria-labelledby="tab-recovery" tabindex="0" hidden>
    <h2>Backup &amp; restore</h2>
    <p>Recover missing categories, exams, and bank questions from an administration backup. Recovered exams start as drafts.</p>
    <label>Administration backup file<input id="recovery-file" type="file" accept=".json,application/json"></label>
    <label class="check-label"><input id="recover-bank" type="checkbox" checked> Include question bank</label>
    <div class="actions">
      <button class="secondary" id="recovery-preview" type="button" disabled>Preview recovery</button>
      <button class="primary" id="apply-recovery" type="button" disabled>Recover from backup</button>
    </div>
    <div id="recovery-summary"></div>
    <p id="recovery-status" role="status" class="muted" tabindex="-1"></p>
  </section>`;
}

export function mountRecovery({root,catalogue,onClick,onBankChanged}) {
  const find = selector => root.querySelector(selector);
  const file = find('#recovery-file'), includeBank = find('#recover-bank');
  const preview = find('#recovery-preview'), apply = find('#apply-recovery');
  const summary = find('#recovery-summary'), status = find('#recovery-status');
  let prepared;

  function showPreview() {
    if (!prepared) {
      summary.replaceChildren();
      apply.disabled = true;
      return;
    }
    const {plan} = prepared;
    const bankCount = includeBank.checked ? plan.questions.length : 0;
    const sizeProblem = includeBank.checked && bankCount && !plan.bankFits;
    const blocked = sizeProblem || plan.oversizedExams.length;
    const details = plan.exams.length ? `<details><summary>Exams to recover as drafts</summary><ul>${plan.exams.map(({exam}) => `<li>${esc(exam.title)}</li>`).join('')}</ul></details>` : '';
    summary.innerHTML = `<h3>Recovery preview</h3><ul>
      <li>${quantity(plan.categories.length,'new category','new categories')}</li>
      <li>${quantity(plan.exams.length,'exam')} to recover as drafts · ${quantity(plan.skippedExams,'exact match','exact matches')}</li>
      <li>${quantity(bankCount,'bank question')} to recover${includeBank.checked ? ` · ${quantity(plan.skippedQuestions,'exact match','exact matches')}` : ''}</li>
      </ul>${details}
      ${sizeProblem ? '<p class="error">The bank recovery exceeds the size available. Clear Include question bank to recover the catalogue separately.</p>' : ''}
      ${plan.oversizedExams.length ? '<p class="error">An exam is too large for a recovery request. Reduce its size in the backup and preview again.</p>' : ''}`;
    apply.disabled = Boolean(blocked) || !(plan.categories.length || plan.exams.length || bankCount);
  }

  file.addEventListener('change',() => {
    prepared = null;
    status.textContent = '';
    preview.disabled = !file.files[0];
    showPreview();
  });
  includeBank.addEventListener('change',showPreview);

  onClick('recovery-preview', async () => {
    const selected = file.files[0];
    if (!selected) return;
    prepared = null;
    showPreview();
    status.textContent = 'Validating backup and checking the existing catalogue…';
    try {
      const incoming = readAdminBackup(parseJSON(await selected.text(),Infinity));
      await catalogue.refresh();
      const {revision,backup} = await catalogue.backupSnapshot();
      const plan = recoveryPlan(incoming,readAdminBackup(backup),revision);
      for (const {exam} of plan.exams) await assertDecodableFigures(exam.questions);
      if (includeBank.checked && plan.bankFits) await assertDecodableFigures(plan.questions);
      if (file.files[0] !== selected) return;
      prepared = {revision,bankRevision:backup.questionBank.revision,plan};
      status.textContent = '';
      showPreview();
    } catch (error) {
      status.textContent = '';
      throw error;
    }
  },'Couldn’t preview recovery');

  onClick('apply-recovery',async () => {
    const requested = prepared;
    if (!requested || apply.disabled) return;
    const {plan,revision,bankRevision} = requested;
    const restoreBank = includeBank.checked && plan.questions.length > 0;
    if (!await confirmAction({
      title:'Recover from backup?',
      message:`Add ${quantity(plan.categories.length,'category','categories')}, ${quantity(plan.exams.length,'draft')}, and ${quantity(restoreBank ? plan.questions.length : 0,'bank question')}.`,
      label:'Recover content'
    })) return;
    apply.disabled = preview.disabled = file.disabled = includeBank.disabled = true;
    const done = {categories:0,exams:0,questions:0};
    const report = prefix => {
      status.textContent = `${prefix} Added ${quantity(done.categories,'category','categories')}, ${quantity(done.exams,'draft')}, and ${quantity(done.questions,'bank question')}.`;
    };
    try {
      await catalogue.refresh();
      if (catalogue.state.revision !== revision) throw Error('The catalogue changed. Preview the backup again.');
      if (restoreBank) {
        if ((await api(bankEndpoint)).revision !== bankRevision) throw Error('The question bank changed. Preview the backup again.');
        await assertDecodableFigures(plan.questions);
      }
      const categoryIds = new Map(plan.categoryIds);
      const target = id => categoryIds.get(plan.sourceIndex.get(id));
      for (const category of plan.categories) {
        const {id} = await catalogue.mutate({action:'saveCategory',name:category.name,order:category.order,
          parentId:category.parentId ? target(category.parentId) : null});
        categoryIds.set(plan.sourceIndex.get(category.id),id);
        done.categories++;
        report('Recovering.');
      }
      for (const {exam,metadata} of plan.exams) {
        const result = await catalogue.mutate({action:'recoverExam',...metadata,categoryId:target(metadata.categoryId),exam});
        if (!result.skipped) done.exams++;
        report('Recovering.');
      }
      if (restoreBank) {
        let expectedRevision = bankRevision;
        for (const questions of recoveryBankBatches(plan.questions)) {
          const result = await api(bankEndpoint,{action:'recoverBankQuestions',bankRevision:expectedRevision,questions});
          expectedRevision = result.revision;
          done.questions += result.added;
          report('Recovering.');
        }
      }
      report('Recovery complete.');
      notify('Backup recovery complete.');
    } catch (error) {
      report('Recovery paused. Preview the same file again to continue.');
      throw error;
    } finally {
      if (restoreBank) onBankChanged();
      prepared = null;
      preview.disabled = !file.files[0];
      file.disabled = includeBank.disabled = false;
      showPreview();
      status.focus();
    }
  },'Couldn’t complete recovery');

  return {
    reset() {
      prepared = null;
      file.value = '';
      includeBank.checked = true;
      preview.disabled = true;
      status.textContent = '';
      showPreview();
    }
  };
}
