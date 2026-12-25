const banner = document.createElement('div');
banner.className = 'feedback';
banner.innerHTML = `
  <div class="feedback-message">
    <div class="feedback-error" role="alert" aria-atomic="true"></div>
    <div class="feedback-status" role="status" aria-atomic="true"></div>
  </div>
  <button type="button" aria-label="Dismiss notification" hidden>×</button>`;
document.body.append(banner);

const errorRegion = banner.querySelector('.feedback-error');
const statusRegion = banner.querySelector('.feedback-status');
const dismiss = banner.querySelector('button');
let notificationTimer;
let notificationSource;

export function clearNotice() {
  clearTimeout(notificationTimer);
  const hadFocus = document.activeElement === dismiss;
  banner.removeAttribute('data-kind');
  errorRegion.replaceChildren();
  statusRegion.replaceChildren();
  dismiss.hidden = true;
  if (hadFocus) {
    if (notificationSource?.isConnected) notificationSource.focus({preventScroll: true});
    if (document.activeElement === document.body) document.querySelector('main')?.focus({preventScroll: true});
  }
  notificationSource = null;
}

dismiss.addEventListener('click', clearNotice);

export function notify(text, {error = false, title = error ? 'Something went wrong' : ''} = {}) {
  clearTimeout(notificationTimer);
  if (!banner.contains(document.activeElement)) notificationSource = document.activeElement;
  const region = error ? errorRegion : statusRegion;
  (error ? statusRegion : errorRegion).replaceChildren();
  region.replaceChildren();
  if (title) {
    const heading = document.createElement('strong');
    heading.textContent = title;
    region.append(heading);
  }
  const message = document.createElement('p');
  message.textContent = text;
  region.append(message);
  banner.dataset.kind = error ? 'error' : 'status';
  dismiss.hidden = false;
  if (!error) notificationTimer = setTimeout(() => {
    if (!banner.matches(':hover, :focus-within')) clearNotice();
  }, 5000);
}

const dialog = document.createElement('dialog');
dialog.className = 'confirmation';
dialog.setAttribute('aria-labelledby', 'confirmation-title');
dialog.setAttribute('aria-describedby', 'confirmation-message');
dialog.innerHTML = `
  <form method="dialog">
    <h2 id="confirmation-title"></h2>
    <p id="confirmation-message"></p>
    <div id="confirmation-detail" hidden></div>
    <div class="actions">
      <button type="submit" value="cancel" autofocus>Cancel</button>
      <button type="submit" value="confirm"></button>
    </div>
  </form>`;
document.body.append(dialog);

const dialogTitle = dialog.querySelector('h2');
const dialogMessage = dialog.querySelector('p');
const dialogDetail = dialog.querySelector('#confirmation-detail');
const confirmButton = dialog.querySelector('[value=confirm]');
let resolveConfirmation;

dialog.addEventListener('close', () => {
  resolveConfirmation?.(dialog.returnValue === 'confirm');
  resolveConfirmation = null;
  try { if (dialogDetail.childElementCount) window.MathJax?.typesetClear?.([dialogDetail]); } catch {}
  dialogDetail.replaceChildren();
});

export function cancelConfirmation() {
  if (dialog.open) dialog.close('cancel');
}

export function confirmationOpen() {
  return dialog.open;
}

export function confirmAction({title, message, label, detail, destructive = false}) {
  if (resolveConfirmation) return Promise.resolve(false);
  dialogTitle.textContent = title;
  dialogMessage.textContent = message;
  dialogDetail.hidden = !detail;
  dialogDetail.replaceChildren(...(detail ? [detail] : []));
  confirmButton.textContent = label;
  confirmButton.className = destructive ? 'danger-primary' : 'primary';
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => { resolveConfirmation = resolve; });
}
