import {isPublicSnapshot, snapshotId} from '../domain/catalogue.js';
import {expire, expiredAttempts} from '../domain/timing.js';
import {cancelConfirmation, clearNotice, confirmationOpen, notify} from '../browser/components/feedback.js';
import {createMathRenderer} from '../browser/math.js';
import {mountCatalogue} from './catalogue.js';
import {mountLibrary} from './library.js';
import {openLocalStore} from './local-store.js';
import {mountNavigation} from './navigation.js';
import {mountNotebook} from './notebook.js';
import {mountPrepare} from './prepare.js';
import {createPractice} from './practice.js';
import {mountPrompt} from '../browser/components/prompt.js';
import {mountQuiz} from './quiz.js';
import {mountReviews} from './reviews.js';
import {parseRoute, resolveRoute, routeHash} from './router.js';
import {mountTransfer} from './transfer.js';
import {homeView} from './views/home.js';
import {dashboardView, detailView, libraryView} from './views/library.js';
import {settingsView, storageErrorView} from './views/transfer.js';

const root = document.getElementById('app');
const store = await openLocalStore();
const math = createMathRenderer(root);
let route = {page:'home'};
let message = '';
let unmountCatalogue;

async function guard(work) {
  try { await work(); }
  catch (error) {
    message = error.message;
    const inline = root.querySelector('#error');
    if (inline) {
      inline.textContent = message;
      inline.hidden = false;
    }
    notify(message,{error:true});
  }
}

const navigation = mountNavigation(root, () => route, () => !confirmationOpen());
const practice = createPractice({
  store, route:() => route, navigate,
  showTime:ms => quiz.showTime(ms),
  async onExpire(expired) {
    const attempt = practice.current();
    if (attempt?.finishedAt != null) {
      await navigate('results',attempt.id);
      notify('Time expired. Exam submitted.');
    } else if ((route.page === 'notebook' ||
      ['detail','prepare'].includes(route.page) && expired.some(a => a.examId === route.id)) && !confirmationOpen()) {
      render();
    } else {
      library.refreshAfterTimeout();
    }
  }
});
const library = mountLibrary(root,store,practice.begin);
const prepare = mountPrepare({root,store,startPublic:library.startPublic,navigate});
const notebook = mountNotebook({root,store,begin:practice.begin,refreshPractice:library.refreshPractice,math});
const quiz = mountQuiz({root,store,practice,render,navigate,guard,refreshPractice:library.refreshPractice});
const reviews = mountReviews({root,store,render,navigate,math});
const transfers = mountTransfer({root,store,navigate,render,guard,clearError:() => { message = ''; }});
const prompt = mountPrompt(root,guard);

const views = {
  home:homeView,
  dashboard:() => dashboardView(store.data,library.study),
  library:() => libraryView(store.data),
  notebook:notebook.view,
  prepare:prepare.view,
  detail:() => detailView(store.data,store.exam(route.id)),
  exam:() => quiz.view(store.attempt(route.id),message),
  results:() => reviews.view(store.attempt(route.id)),
  import:() => transfers.view(message),
  prompt:prompt.view,
  settings:() => settingsView(store.data.theme,message)
};

function render() {
  unmountCatalogue?.();
  unmountCatalogue = undefined;
  document.documentElement.dataset.theme = store.data.theme;
  navigation.render(route.page);
  math.clear();
  if (store.error) {
    delete document.documentElement.dataset.view;
    root.innerHTML = storageErrorView(store.error);
    return;
  }
  const page = route.page;
  root.innerHTML = views[page]();
  document.documentElement.dataset.view = page;
  const title = page === 'home' ? 'Explore' : root.querySelector('h1')?.textContent;
  document.title = title ? title + ' · Personal Exam' : 'Personal Exam';
  if (page === 'results') reviews.bind();
  if (page === 'home') unmountCatalogue = mountCatalogue(root.querySelector('#public-catalogue'),exam => navigate('prepare',snapshotId(exam)));
  if (page === 'prepare') prepare.load(route.id);
  if (page === 'dashboard') library.refreshRecent();
  practice.sync();
  math.render();
}

function show(next) {
  if (next.page === 'results') reviews.reset();
  if (next.page === 'exam' && (route.page !== 'exam' || next.id !== route.id)) quiz.reset();
  route = next;
  render();
  const panel = root.firstElementChild;
  const data = store.data;
  let update;
  if (next.page === 'detail') update = library.refreshPractice(next.id);
  if (next.page === 'notebook' && data.exams.some(isPublicSnapshot)) update = library.refreshCatalogue(() => panel.isConnected);
  update?.then(() => {
    if (panel.isConnected && store.data !== data) render();
  }).catch(() => { /* Last saved settings remain available offline. */ });
}

async function navigate(page,id) {
  if (route.page === 'exam') await practice.pause();
  cancelConfirmation();
  clearNotice();
  message = '';
  const next = {page,id};
  location.hash = routeHash(next);
  show(next);
  navigation.focusPage();
}

const actions = {
  nav: ({page}) => navigate(page),
  detail: ({exam}) => navigate('detail',exam),
  'practice-topic': notebook.practice,
  'study-notebook': props => { notebook.focusTopic(props); return navigate('notebook'); },
  'study-practice': (props,source) => notebook.practice(props,source,false),
  ...prepare.actions, ...quiz.actions, ...reviews.actions, ...transfers.actions
};
root.addEventListener('click', event => {
  if (event.target.closest('#browse-exams')) {
    event.preventDefault();
    const catalogue = root.querySelector('#public-catalogue');
    catalogue.tabIndex = -1;
    catalogue.focus();
    catalogue.scrollIntoView();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (button && !button.disabled && Object.hasOwn(actions,button.dataset.action)) {
    const work = () => {
      if (button.isConnected) return actions[button.dataset.action](button.dataset,button);
    };
    guard(() => route.page === 'exam' ? quiz.queue(work) : work());
  }
});

function restoreRoute() {
  const next = resolveRoute(location.hash,store);
  if (next.redirect) history.replaceState(null,'',routeHash(next));
  show(next);
}

window.addEventListener('hashchange', () => guard(async () => {
  const next = parseRoute(location.hash);
  if (next.page === route.page && (!next.id || next.id === route.id)) return;
  cancelConfirmation();
  if (route.page === 'exam') await quiz.queue(practice.pause);
  clearNotice();
  message = '';
  restoreRoute();
  navigation.focusPage();
}));

async function refreshLocalData() {
  if (store.error) return;
  try {
    if (!await store.reload()) return;
    practice.resetClock();
    quiz.reset();
    cancelConfirmation();
    restoreRoute();
    notify('Local data updated from another tab.');
  } catch (error) {
    store.reportError(error.message);
    render();
    notify(error.message,{error:true});
  }
}
store.onChange(refreshLocalData);

window.addEventListener('load',math.render);
window.addEventListener('pageshow',practice.sync);
window.addEventListener('pagehide',() => guard(practice.pause));
window.addEventListener('focus',async () => {
  await refreshLocalData();
  if (route.page === 'dashboard') library.refreshRecent();
});
document.addEventListener('visibilitychange',() => {
  if (document.hidden) guard(practice.pause);
  else practice.sync();
  practice.tick();
});
if (!store.error && expiredAttempts(store.data).length) {
  try { await store.update(expire,['attempts']); }
  catch (error) {
    await guard(async () => {
      await store.reload();
      if (expiredAttempts(store.data).length) throw error;
    });
  }
}
restoreRoute();
setInterval(practice.tick,500);
if ('serviceWorker' in navigator && ['https:','http:'].includes(location.protocol)) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline installation unavailable:',error.message));
}
