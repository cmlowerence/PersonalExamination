import {btn, data, esc, heading, statusError} from '../../browser/components/html.js';

const fileButton = (label, id, accept) => `<label class="file-btn secondary">${label}<input id="${id}" type="file" accept="${accept}"></label>`;

export function importView(text, message) {
  return `${heading('JSON feeder','Import an examination','Paste JSON or choose a .json file. Markdown JSON fences are accepted.')}
    <section class="panel"><div class="actions">${fileButton('Choose JSON file','exam-file','.json,application/json,.txt')}
      ${btn('Load sample','sample')}${btn('Copy AI prompt','nav',data('page','prompt'))}</div>
      <label for="json">Examination JSON</label>
      <textarea class="code" id="json" rows="16" spellcheck="false" placeholder='{"schemaVersion":"1.0", ...}'>${esc(text)}</textarea>
      ${statusError(message)}<div id="validation" aria-live="polite"></div>
      <div class="actions">${btn('Validate JSON','validate')}${btn('Import examination','import','','primary')}</div>
      <p class="muted">Duplicate exam IDs are rejected to protect old attempts. Use a new ID for revised examinations. Maximum 1,000 questions per exam and subject to browser storage space.</p>
    </section>`;
}

export function settingsView(theme, message) {
  return `${heading('Local preferences','Settings & backup','Your exams and attempts are stored in this browser, not on a server.')}
    <section class="panel"><h2>Appearance</h2>${btn(theme === 'dark' ? 'Use light theme' : 'Use dark theme','theme')}
    <hr><h2>Backup & restore</h2>
    <p>Export a backup regularly. Clearing site data or changing devices may remove access to your exams. Importing a backup replaces the entire local library.</p>
    <div class="actions">${btn('Export full backup','backup','','primary')}${fileButton('Restore backup','backup-file','.json,application/json')}</div>
    <hr><h2>Offline installation</h2>
    <p>On Chrome or Edge, use the browser menu to install this app. On Android, use Add to Home screen. Installation depends on browser support and HTTPS or localhost.</p>
    <p class="muted">For exam integrity, answer keys are hidden in the normal exam interface, not encrypted. This is a private practice tool, not a proctored exam system.</p>
    ${statusError(message)}</section>`;
}

export function storageErrorView(message) {
  return `${heading('Storage problem','Cannot open local data',message)}
    <section class="panel">${btn('Download original stored data','raw-backup')}${btn('Reset local storage','reset','','danger')}
    <p>Reset permanently removes local data. Export first if possible.</p></section>`;
}
