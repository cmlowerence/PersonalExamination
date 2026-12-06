import {btn, esc, heading} from '../../browser/components/html.js';
import {makePrompt} from '../../domain/prompt.js';

export function promptView(promptValues) {
  const value = promptValues || {};
  return `${heading('Exam tools','Generate an AI prompt','Enter the exam requirements, then copy the prompt into your AI tool and import the JSON it returns.')}
    <div class="prompt-layout">
      <section class="panel"><h2>Exam requirements</h2><form id="prompt-form" novalidate>
        <label>Exam title<input name="title" maxlength="300" required value="${esc(value.title)}"></label>
        <div class="form-grid">
          <label>Question count<input name="count" type="number" min="1" max="1000" required value="${esc(value.count)}"></label>
          <label>Duration in minutes<input name="duration" type="number" min="0.01" max="1440" step="any" value="${esc(value.duration)}" aria-describedby="duration-hint"></label>
          <label>Correct marks<input name="correct" type="number" min="0.000001" max="100000" step="any" required value="${esc(value.correct)}"></label>
          <label>Incorrect marks<input name="incorrect" type="number" min="-100000" max="0" step="any" required value="${esc(value.incorrect)}"></label>
        </div>
        <p class="muted" id="duration-hint">Leave duration blank for an untimed exam. Enter zero for no deduction.</p>
        <label>Test description<textarea name="extra" maxlength="550" rows="4" aria-describedby="brief-hint">${esc(value.extra)}</textarea></label>
        <p class="muted" id="brief-hint">In a few lines, include the test title, subjects, topic weightage and any essential syllabus or difficulty requirements.</p>
        <div class="form-grid">
          <label>Original language code<input name="language" placeholder="e.g. en" value="${esc(value.language)}"></label>
          <label>Translation language codes<input name="translations" placeholder="e.g. hi, ta" value="${esc(value.translations?.join(', '))}"></label>
        </div>
        <label class="check-label"><input name="pdf" type="checkbox" ${value.pdf ? 'checked' : ''}> Request a question paper PDF and a separate answer key PDF</label>
        <button class="primary" type="submit">Generate prompt</button>
      </form></section>
      <section class="panel"><h2><label for="prompt-output">Generated prompt</label></h2>
        <textarea id="prompt-output" class="code" rows="17" readonly>${promptValues ? esc(makePrompt(promptValues)) : ''}</textarea>
        <div class="actions">${btn('Copy prompt','copy-prompt',promptValues ? '' : 'disabled','primary')}${btn('Download JSON schema','schema')}</div>
      </section>
    </div>`;
}
