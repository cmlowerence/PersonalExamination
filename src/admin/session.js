import {api} from '../browser/api.js';
import {notify} from '../browser/components/feedback.js';
import {clearValidationOnInput, requireField, resetValidatedForm} from './forms.js';

export function mountSession({form, workspace, panel, logout, status, run, refresh, resetWorkspace}) {
  function show(authenticated) {
    status.hidden = true;
    panel.hidden = authenticated;
    workspace.hidden = !authenticated;
    logout.hidden = !authenticated;
    if (!authenticated) {
      resetValidatedForm(form);
      resetWorkspace();
    }
  }

  async function openWorkspace() {
    try { await refresh(); }
    finally { show(true); }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const {username, password} = form.elements;
      requireField(username, username.value.trim(), 'Enter your username.');
      requireField(password, password.value, 'Enter your password.');
      await api('login', {username:username.value, password:password.value});
      form.reset();
      await openWorkspace();
      notify('Signed in.');
    }, {source:event.submitter, title:'Couldn’t sign in'});
  });
  clearValidationOnInput(form);

  function signOut() {
    show(false);
    form.elements.username.focus();
  }

  logout.addEventListener('click', () => run(async () => {
    await api('logout', {});
    signOut();
    notify('Signed out.');
  }, {source:logout}));

  function restore() {
    return run(async () => {
      let session;
      try { session = await api('session'); }
      catch (error) {
        show(false);
        throw error;
      }
      if (session.authenticated) await openWorkspace();
      else show(false);
    }, {title:'Couldn’t load administration'});
  }

  return {signOut, restore};
}
