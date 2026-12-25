import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {test as base, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sample = fileURLToPath(new URL('../../examples/sample-exam.json', import.meta.url));
const sampleExam = () => JSON.parse(readFileSync(sample,'utf8'));
const test = base.extend({
  // Each test gets a fresh catalogue and the local server's disposable admin login.
  portal: async ({}, use) => {
    const server = spawn(process.execPath, ['server.mjs'], {
      cwd: new URL('../../', import.meta.url), env: {...process.env, PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit']
    });
    const closed = once(server, 'exit');
    try {
      let output = '';
      for await (const chunk of server.stdout) {
        output += chunk;
        const address = output.match(/Personal Exam: (http:\/\/localhost:\d+)\//);
        const password = output.match(/Temporary password: (\S+)\n/);
        if (address && password) {
          await use({url: address[1], password: password[1]});
          return;
        }
      }
      throw new Error('Local portal exited before startup');
    } finally {
      server.kill();
      await closed;
    }
  }
});

async function checkLayout(page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
}
async function checkAccessibility(page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations.map(v => ({rule: v.id, nodes: v.nodes.map(n => n.target)}))).toEqual([]);
}
async function navigate(page, label) {
  const menu = page.getByRole('button', {name:'Menu', exact:true});
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('link', {name:label, exact:true}).click();
  await expect(page.locator('main')).toBeFocused();
}

test('catalogue, keyboard navigation and dark mode', async ({page, portal}) => {
  await page.goto(portal.url);
  await expect(page.getByRole('heading', {name:'No public exams yet'})).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', {name:'Skip to content'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await checkLayout(page);
  await checkAccessibility(page);
  await navigate(page, 'Settings');
  await page.getByRole('button', {name:'Use dark theme'}).click();
  await expect(page.getByRole('button', {name:'Use light theme'})).toBeFocused();
  await navigate(page, 'Explore');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.getByRole('heading', {name:'No public exams yet'})).toBeVisible();
  await checkAccessibility(page);
  await navigate(page, 'My dashboard');
  await checkLayout(page);
  await navigate(page, 'AI prompt');
  const title = page.getByLabel('Exam title');
  await expect(title).toHaveValue('');
  await expect(page.getByLabel('Question count')).toHaveValue('');
  await expect(page.getByLabel('Generated prompt')).toHaveValue('');
  await title.fill('   ');
  await page.getByRole('button', {name:'Generate prompt'}).click();
  await expect(page.getByRole('alert')).toContainText('Enter an examination title.');
  await expect(title).toBeFocused();
  await title.fill('Practice paper');
  await page.getByLabel('Question count').fill('12');
  await page.getByLabel('Correct marks', {exact:true}).fill('1');
  await page.getByLabel('Incorrect marks').fill('0');
  await page.getByLabel('Test description').fill('General studies, history 60%, geography 40%.');
  await page.getByLabel('Translation language codes').fill('hi');
  await page.getByLabel('Request a question paper PDF and a separate answer key PDF').check();
  await page.getByRole('button', {name:'Generate prompt'}).click();
  await expect(page.getByLabel('Generated prompt')).toHaveValue(/self-contained explanation[\s\S]*two separate PDF files/);
  const profile = page.getByRole('link', {name:'GitHub profile'});
  await expect(profile).toHaveAttribute('href','https://github.com/cmlowerence');
  await expect(profile.locator('.compact-label')).toHaveCSS('position', page.viewportSize().width <= 540 ? 'absolute' : 'static');
  await checkLayout(page);
});

test('private import, keyboard answers, offline resume and review', async ({page, context, portal}) => {
  await page.goto(portal.url);
  await page.getByRole('button', {name:'Load sample exam'}).click();
  await page.getByRole('button', {name:'Validate JSON'}).click();
  await expect(page.locator('#validation')).toContainText('5 questions');
  await checkAccessibility(page);
  await page.getByRole('button', {name:'Import examination'}).click();
  await page.getByRole('button', {name:'Start test'}).click();
  const answer = page.getByRole('radio', {name:/25 January 1971/});
  await answer.focus();
  await page.keyboard.press('Space');
  await expect(answer).toBeFocused();
  await expect(answer).toBeChecked();
  await page.getByRole('button', {name:'Mark for review', exact:true}).click();
  await expect(page.getByRole('button', {name:'Unmark review'})).toBeFocused();
  await checkLayout(page);
  await checkAccessibility(page);
  await page.getByRole('button', {name:'Save & next'}).click();
  await expect(page.locator('.question-text')).toBeFocused();
  await page.getByLabel('Enter a number').fill('3');
  await page.getByRole('button', {name:'Save & exit'}).click();
  await navigate(page, 'My tests');
  await expect(page.getByRole('article')).toContainText('In progress');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve =>
      navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', {name:'Resume'}).click();
  await expect(page.getByLabel('Enter a number')).toHaveValue('3');
  const submit = page.getByRole('button', {name:'Submit examination', exact:true});
  await expect(submit).toHaveCSS('transition-property', 'none');
  await submit.click();
  const confirmation = page.getByRole('dialog', {name:'Submit examination?'});
  await expect(confirmation.getByRole('button', {name:'Cancel'})).toBeFocused();
  await expect(confirmation).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(submit).toBeFocused();
  await submit.click();
  await confirmation.getByRole('button', {name:'Submit exam', exact:true}).click();
  await expect(page.locator('.results-stats')).toContainText('2 / 5');
  await page.getByRole('tab', {name:'Answer review'}).click();
  await page.getByLabel('Filter answers').selectOption('flagged');
  await expect(page.locator('.review-card:visible')).toHaveCount(1);
  await checkLayout(page);
  await checkAccessibility(page);
  await page.getByRole('tab', {name:'Performance'}).click();
  await page.getByRole('button', {name:'Retry mistakes'}).click();
  await expect(page.locator('#answered-count')).toContainText('0 of 3 answered');
});

test('a timed exam expires while submission confirmation is open', async ({page, portal}) => {
  await page.clock.install();
  await page.goto(portal.url);
  await page.getByRole('button', {name:'Load sample exam'}).click();
  const json = page.getByLabel('Examination JSON');
  const exam = JSON.parse(await json.inputValue());
  exam.durationMinutes = 0.5;
  await json.fill(JSON.stringify(exam));
  await page.getByRole('button', {name:'Import examination'}).click();
  await page.getByRole('button', {name:'Start test'}).click();
  await page.getByRole('button', {name:'Submit examination'}).click();
  const confirmation = page.getByRole('dialog', {name:'Submit examination?'});
  await expect(confirmation).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(confirmation).toBeHidden();
  await expect(page.getByText('Time expired · Test results')).toBeVisible();
  await expect(page.locator('.feedback-status')).toHaveText('Time expired. Exam submitted.');
  await expect(page.locator('main')).toBeFocused();
});

test('publish a draft, filter the public card and start the published exam', async ({page, portal}) => {
  await page.goto(portal.url + '/admin/');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(portal.password);
  await page.getByRole('button', {name:'Sign in'}).click();
  const tabs = page.getByRole('tablist', {name:'Administration workspace'});
  await tabs.getByRole('tab', {name:'Examinations'}).focus();
  await page.keyboard.press('End');
  await expect(tabs.getByRole('tab', {name:'Categories'})).toBeFocused();
  await page.getByLabel('Category name').fill('General studies');
  await page.getByRole('button', {name:'Save category'}).click();
  await expect(page.locator('#categories')).toContainText('General studies');
  await tabs.getByRole('tab', {name:'Exam editor'}).click();
  const publish = page.getByRole('button', {name:'Publish exam', exact:true});
  const feedback = page.getByRole('alert');
  const json = page.getByLabel('Examination JSON');
  const category = page.getByRole('combobox', {name:'Category', exact:true});
  await publish.click();
  await expect(feedback).toContainText('Paste examination JSON or upload a JSON file');
  await expect(feedback).toBeInViewport();
  await expect(json).toHaveAttribute('aria-invalid', 'true');
  await json.fill('{"schemaVersion":"1.0","id":"incomplete"}');
  await publish.click();
  await expect(feedback).toContainText('title: required');
  await expect(feedback).toBeInViewport();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('Upload JSON file').setInputFiles(sample);
  await page.getByRole('button', {name:'Validate & preview'}).click();
  await expect(page.locator('#preview-output')).toContainText('5 questions');
  await page.getByRole('button', {name:'Save draft'}).click();
  await expect(feedback).toContainText('Choose a category');
  await expect(feedback).toBeInViewport();
  await expect(category).toHaveAttribute('aria-invalid', 'true');
  await category.selectOption({label:'General studies'});
  await page.getByLabel('Badge 1').fill('Featured');
  await page.getByLabel('Badge 2').fill('Bilingual');
  await page.getByLabel('Display order').fill('-7');
  await page.getByRole('button', {name:'Save draft'}).click();
  await expect(page.getByRole('heading', {name:/Editing Sample/})).toBeVisible();
  await tabs.getByRole('tab', {name:'Examinations'}).click();
  await expect(page.locator('#exams')).toContainText('DRAFT');
  await checkLayout(page);
  await checkAccessibility(page);
  await page.getByRole('button', {name:'Publish', exact:true}).click();
  const confirmation = page.getByRole('dialog', {name:'Publish exam?'});
  await confirmation.getByRole('button', {name:'Cancel'}).click();
  await expect(page.locator('#exams')).toContainText('DRAFT');
  await page.getByRole('button', {name:'Publish', exact:true}).click();
  await confirmation.getByRole('button', {name:'Publish exam', exact:true}).click();
  await expect(page.locator('#exams')).toContainText('PUBLISHED');
  const before = await (await page.request.get(portal.url + '/api/catalogue')).json();
  await page.getByRole('button', {name:'Edit JSON'}).click();
  await expect(page.getByLabel('Badge 1')).toHaveValue('Featured');
  await page.getByLabel('Badge 1').fill('Recommended');
  await page.getByRole('button', {name:'Save card details'}).click();
  await expect.poll(async () => {
    const published = await (await page.request.get(portal.url + '/api/catalogue')).json();
    return published.exams[0].badges;
  }).toEqual(['Recommended','Bilingual']);
  const after = await (await page.request.get(portal.url + '/api/catalogue')).json();
  expect(after.exams[0].revision).toBe(before.exams[0].revision);
  const additionalExam = await page.request.post(portal.url + '/api/admin', {
    headers:{Origin:portal.url,'X-PE-Request':'1'},
    data:{action:'saveExam',catalogueRevision:after.revision,categoryId:after.exams[0].categoryId,
      type:'mock_test',status:'published',displayOrder:0,exam:{
        ...JSON.parse(await json.inputValue()), id:'additional-mock', title:'Additional mock'
      }}
  });
  expect(additionalExam.ok()).toBe(true);
  await page.getByRole('button', {name:'Sign out'}).click();
  await expect(page.getByRole('button', {name:'Sign in'})).toBeVisible();
  await page.route('**/api/catalogue', async route => {
    const response = await route.fetch();
    const catalogue = await response.json();
    // Catalogue entries published before this release have no marking summary.
    delete catalogue.exams.find(exam => exam.id === after.exams[0].id).marking;
    await route.fulfill({response, json:catalogue});
  }, {times:1});
  await page.getByRole('link', {name:'Public site'}).click();
  const card = page.getByRole('article', {name:/Sample examination/});
  await expect(card).toContainText('5 questions');
  await expect(card).toContainText('10 min');
  await expect(card.locator('.card-badges')).toHaveText('RecommendedBilingual');
  await card.scrollIntoViewIfNeeded();
  const marking = card.locator('.card-marking');
  await expect(marking).toContainText('Correct +1');
  await expect(marking).toContainText('Wrong -0.25');
  const titleBox = await card.getByRole('heading').boundingBox();
  const markingBox = await marking.boundingBox();
  expect(markingBox.y).toBeGreaterThan(titleBox.y + titleBox.height);
  if (page.viewportSize().width === 320) {
    await expect(marking.locator('.compact-label').first()).toHaveCSS('position','absolute');
  }
  const list = page.getByRole('article');
  await expect(list.first()).toHaveAccessibleName(/Sample examination/);
  await page.getByLabel('Sort by').selectOption('title');
  await expect(list.first()).toHaveAccessibleName('Additional mock');
  await page.getByLabel('Sort by').selectOption('preferred');
  await page.getByRole('button', {name:'General studies'}).click();
  await expect(page.getByRole('button', {name:'General studies'})).toHaveAttribute('aria-pressed','true');
  await page.getByLabel('Search exams').fill('general');
  await expect(card).toBeVisible();
  await page.getByLabel('Test type').selectOption('quiz');
  await expect(page.getByRole('heading', {name:'No matching exams'})).toBeVisible();
  await page.getByRole('button', {name:'Clear filters'}).click();
  await expect(page.getByLabel('Search exams')).toBeFocused();
  await checkLayout(page);
  await checkAccessibility(page);
  await page.route('**/api/exam?*', route => route.fulfill({
    status: 404, json: {error: 'This examination is no longer available.'}
  }), {times:1});
  await card.getByRole('button', {name:'Start test'}).click();
  const unavailable = page.locator('#prepare-exam').getByRole('alert');
  await expect(unavailable).toContainText('This examination is no longer available.');
  await expect(unavailable).toBeInViewport();
  await page.getByRole('button', {name:'Retry',exact:true}).click();
  await expect(page.getByRole('heading', {name:/Sample examination/,level:1})).toBeVisible();
  await expect(page.getByText(sampleExam().description,{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Start practice'})).toHaveCount(0);
  await expect(page.locator('.quiz-topbar')).toHaveCount(0);
  await page.getByRole('button', {name:'Start test',exact:true}).click();
  await expect(page.locator('#answered-count')).toContainText('0 of 5 answered');
});

test('language toggle, sticky time and question timing survive navigation', async ({page, portal}) => {
  await page.clock.install();
  await page.goto(portal.url);
  await page.getByRole('button', {name:'Load sample exam'}).click();
  const json = page.getByLabel('Examination JSON');
  const exam = JSON.parse(await json.inputValue());
  exam.questions[0].passage = 'Context for the original question. '.repeat(110);
  exam.questions[0].translations.hi.passage = 'मूल प्रश्न का संदर्भ। '.repeat(150);
  const q2 = exam.questions[1];
  delete q2.translations;
  q2.language = 'en';
  q2.languageLocked = true;
  q2.question = 'Language-subject wording stays in English.';
  await json.fill(JSON.stringify(exam));
  await page.getByRole('button', {name:'Import examination'}).click();
  await page.getByRole('button', {name:'Start test'}).click();
  const language = page.getByRole('button', {name:/question language/});
  await expect(language).toHaveAccessibleName('EN, question language English. Switch to Hindi');
  await language.focus();
  await page.keyboard.press('Enter');
  await expect(language).toBeFocused();
  await expect(language).toHaveAccessibleName('HI, question language Hindi. Switch to English');
  await expect(page.locator('.question-text')).toHaveAttribute('lang','hi');
  const translated = page.getByRole('radio', {name:/25 जनवरी 1971/});
  await translated.check();
  await page.evaluate(() => window.scrollTo(0,900));
  await expect(page.getByRole('timer')).toBeInViewport({ratio:1});
  await expect(language).toBeInViewport({ratio:1});
  await checkLayout(page);
  await page.clock.fastForward(4500);
  await page.getByRole('button', {name:'Save & next'}).click();
  await expect(page.locator('.question-text')).toHaveText(q2.question);
  await expect(page.getByText('Language question · original wording')).toBeVisible();
  await expect(language).toHaveAccessibleName('HI, question language Hindi. Switch to English');
  await page.clock.fastForward(2400);
  await page.getByRole('button', {name:'Previous'}).click();
  await language.click();
  await expect(language).toBeFocused();
  await expect(page.getByRole('radio', {name:/25 January 1971/})).toBeChecked();
  await page.getByRole('button', {name:'Save & exit'}).click();
  await page.clock.fastForward(14000);
  await page.getByRole('button', {name:'Resume exam'}).click();
  await page.getByRole('button', {name:'Submit examination', exact:true}).click();
  await page.getByRole('dialog').getByRole('button', {name:'Submit exam', exact:true}).click();
  await page.getByRole('tab', {name:'Question timing'}).click();
  const timing = page.getByRole('table').getByRole('row');
  await expect(timing.nth(1).getByRole('cell', {name:'correct', exact:true})).toBeVisible();
  await expect(timing.nth(1).getByRole('cell').last()).toHaveText(/[4-9] sec/);
  await expect(timing.nth(2).getByRole('cell').last()).toHaveText(/[2-5] sec/);
  await expect(timing.nth(3)).toContainText('—');
  await checkLayout(page);
  await checkAccessibility(page);
});

test('admin topics, exam overview and targeted notebook practice work together', async ({page, portal}) => {
  test.setTimeout(60_000);
  await page.goto(portal.url + '/admin/');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(portal.password);
  await page.getByRole('button', {name:'Sign in'}).click();
  await page.getByRole('tab', {name:'AI prompt'}).click();
  const prompt = page.getByRole('tabpanel',{name:'AI prompt'});
  await prompt.getByLabel('Exam title').fill('Physics practice');
  await prompt.getByLabel('Question count').fill('5');
  await prompt.getByLabel('Correct marks', {exact:true}).fill('1');
  await prompt.getByLabel('Incorrect marks').fill('0.375');
  await prompt.getByRole('button', {name:'Generate prompt'}).click();
  await expect(prompt.getByLabel('Generated prompt')).toHaveValue(/"incorrect": -0\.375/);

  await page.getByRole('tab', {name:'Categories'}).click();
  await page.getByLabel('Category name').fill('Science');
  await page.getByRole('button', {name:'Save category'}).click();
  await expect(page.locator('#categories')).toContainText('Science');
  await page.getByRole('tab', {name:'Examinations'}).click();
  await page.getByText('Import JSON files as drafts',{exact:true}).click();
  await page.getByLabel('Draft category').selectOption({label:'Science'});
  const feeder = sampleExam();
  delete feeder.questions[4].topic;
  await page.getByLabel('Exam JSON files').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(feeder))});
  await page.getByRole('button', {name:'Import drafts',exact:true}).click();
  await expect(page.locator('#exams')).toContainText('DRAFT');
  await expect(page.getByLabel('Filter by category').locator('option:checked')).toHaveText('Science');
  await page.getByRole('button', {name:'Edit JSON'}).click();
  const editor = page.getByRole('tabpanel',{name:'Exam editor'});
  await editor.getByText('Notebook topics',{exact:true}).click();
  await editor.getByLabel('Topic for untagged questions').fill('Arithmetic drills');
  await editor.getByRole('button',{name:'Fill missing topics'}).click();
  await expect(editor.getByLabel('Examination JSON')).toHaveValue(/"topic": "Arithmetic drills"/);
  await expect(editor.getByLabel('Incorrect deduction')).toHaveValue('0.25');
  await editor.getByLabel('Incorrect deduction').fill('0.5');
  await editor.getByRole('button', {name:'Apply marking to JSON'}).click();
  await expect(editor.getByLabel('Examination JSON')).toHaveValue(/"incorrect": -0\.5/);
  await editor.getByText('Notebook topic coverage',{exact:true}).click();
  await expect(editor.getByText('Arithmetic drills · 1',{exact:true})).toBeVisible();
  await editor.getByLabel('Allow Practice mode').check();
  await editor.getByRole('button', {name:'Publish exam',exact:true}).click();
  await page.getByRole('dialog').getByRole('button', {name:'Publish exam',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Changes saved.'})).toBeVisible();

  await page.getByRole('link', {name:'Public site'}).click();
  const card = page.getByRole('article',{name:/Sample examination/});
  await expect(card.getByText('Practice available',{exact:true})).toBeVisible();
  await card.getByRole('button',{name:'Start test'}).click();
  await expect(page.getByRole('heading',{name:feeder.title,level:1})).toBeVisible();
  await expect(page.getByText(feeder.description,{exact:true})).toBeVisible();
  expect(await page.evaluate(async () => {
    const {openLocalStore} = await import('/src/public/local-store.js');
    return (await openLocalStore()).data.attempts.length;
  })).toBe(0);
  await expect(page.getByRole('timer')).toHaveCount(0);
  await checkLayout(page);
  await page.getByRole('button',{name:'Start practice'}).click();
  await expect(page.getByRole('timer',{name:'Time elapsed'})).toBeVisible();
  const check = page.getByRole('button',{name:'Check answer'});
  await expect(check).toBeDisabled();
  await page.getByRole('radio',{name:/25 January 1971/}).check();
  await check.click();
  await expect(page.getByRole('region',{name:'Correct · 1 mark'})).toContainText('Explanation');
  await checkLayout(page);
  await checkAccessibility(page);
  await page.getByRole('radio',{name:/15 April 1948/}).check();
  await expect(page.locator('.practice-feedback')).toHaveCount(0);
  await check.click();
  await expect(page.locator('.practice-feedback')).toContainText('Incorrect · -0.5 marks');
  await page.getByRole('button',{name:'Mark for review',exact:true}).click();
  await page.getByRole('button',{name:'Save & exit'}).click();
  await page.getByRole('button',{name:'Resume exam'}).click();
  await expect(page.getByRole('timer',{name:'Time elapsed'})).toBeVisible();
  await page.getByRole('button',{name:'Submit examination',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Submit exam',exact:true}).click();
  await expect(page.getByText('Practice results',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Mistake notebook'}).click();
  await page.getByLabel('Question status').selectOption('flagged');
  const history = page.locator('.notebook-topic').filter({has:page.getByRole('heading',{name:'History',exact:true})});
  await history.getByText('Review 1 question',{exact:true}).click();
  await expect(history.getByText('Flagged',{exact:true})).toBeVisible();
  await history.getByRole('button',{name:'Review answer'}).click();
  await expect(page.getByRole('tab',{name:'Answer review'})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#review-q001')).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('heading',{name:'Mistake notebook',level:1})).toBeVisible();
  await history.getByRole('button',{name:'Practice 1 question'}).click();
  await expect(page.locator('#answered-count')).toHaveText('0 of 1 answered');
  await page.getByRole('radio',{name:/25 January 1971/}).check();
  await page.getByRole('button',{name:'Submit examination',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Submit exam',exact:true}).click();
  await page.getByRole('button',{name:'Mistake notebook'}).click();
  await expect(page.getByText('No questions match these filters.',{exact:true})).toBeVisible();
  await page.goBack();
  await page.getByRole('button',{name:'Exam details'}).click();
  await page.getByRole('button',{name:'Start test'}).click();
  await expect(page.getByRole('timer',{name:'Time remaining'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Check answer'})).toHaveCount(0);
});

test('the exam overview checks an admin toggle again before starting Practice', async ({page, portal}) => {
  const headers = {Origin:portal.url,'X-PE-Request':'1'};
  const post = async (endpoint,data) => {
    const response = await page.request.post(portal.url + '/api/' + endpoint,{headers,data});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post('login',{username:'admin',password:portal.password});
  const category = await post('admin',{action:'saveCategory',name:'Science',catalogueRevision:0});
  const published = await post('admin',{action:'saveExam',categoryId:category.id,type:'mock_test',status:'published',
    practiceEnabled:true,exam:sampleExam(),catalogueRevision:category.catalogue.revision});
  await page.goto(portal.url);
  await page.getByRole('article',{name:/Sample examination/}).getByRole('button',{name:'Start test'}).click();
  const practice = page.getByRole('button',{name:'Start practice'});
  await expect(practice).toBeVisible();
  await post('admin',{action:'saveCard',id:published.id,practiceEnabled:false,catalogueRevision:published.catalogue.revision});
  await practice.click();
  await expect(page.getByRole('alert')).toContainText('Practice is unavailable');
  await expect(practice).toHaveCount(0);
  expect(await page.evaluate(async () => {
    const {openLocalStore} = await import('/src/public/local-store.js');
    return (await openLocalStore()).data.attempts.length;
  })).toBe(0);
  await page.getByRole('button',{name:'Start test',exact:true}).click();
  await expect(page.getByRole('timer',{name:'Time remaining'})).toBeVisible();
});

test('question bank assembles a bilingual 150-question paper and preserves published answers', async ({page, portal}) => {
  test.setTimeout(90_000);
  const headers = {Origin:portal.url,'X-PE-Request':'1'};
  const post = async (endpoint,data) => {
    const response = await page.request.post(portal.url + '/api/' + endpoint,{headers,data});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post('login',{username:'admin',password:portal.password});
  const bankURL = '/api/admin?questionBank=1';
  expect((await fetch(portal.url + bankURL)).status).toBe(401);
  const category = await post('admin',{action:'saveCategory',catalogueRevision:0,name:'TGT',parentId:null,order:0});
  const source = sampleExam();
  const template = source.questions[0];
  source.title = 'Bilingual source';
  source.questions = Array.from({length:150}, (_,index) => ({
    ...template,id:`source-${index}`,question:`Item ${index+1}. ${template.question}`,
    section:index < 75 ? 'Section A' : 'Section B',difficulty:'moderate'
  }));
  await post('admin',{action:'saveExam',catalogueRevision:category.catalogue.revision,
    categoryId:category.id,type:'mock_test',status:'draft',exam:source});

  await page.goto(portal.url + '/admin/');
  await page.getByRole('tab',{name:'Question bank'}).click();
  await page.getByText('Copy questions from an exam',{exact:true}).click();
  await page.getByLabel('Source examination').selectOption({label:source.title});
  await page.getByRole('button',{name:'Select all source questions'}).click();
  await page.getByRole('button',{name:'Copy selected questions'}).click();
  await expect(page.locator('#bank-status')).toHaveText('150 of 150 questions · 0 selected');
  await page.getByRole('combobox',{name:'Difficulty',exact:true}).selectOption('hard');
  await expect(page.locator('#bank-status')).toContainText('0 of 150');
  await page.getByRole('combobox',{name:'Difficulty',exact:true}).selectOption('moderate');
  await page.getByRole('button',{name:'Select visible'}).click();
  await page.getByRole('button',{name:'Add selected to exam editor'}).click();
  const editor = page.getByRole('tabpanel',{name:'Exam editor'});
  await editor.getByLabel('Exam title',{exact:true}).fill('TGT bilingual mock');
  await editor.getByLabel('Duration in minutes').fill('120');
  await page.getByRole('combobox',{name:'Category',exact:true}).selectOption({label:'TGT'});
  await page.getByRole('button',{name:'Move question 1 down',exact:true}).click();
  await expect(page.getByText('Section A · 75 of 150 (50.0%)',{exact:true})).toBeVisible();
  await expect(page.getByText('Section B · 75 of 150 (50.0%)',{exact:true})).toBeVisible();
  await checkLayout(page);
  await page.getByRole('button',{name:'Publish exam',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Publish exam',exact:true}).click();
  await expect(page.locator('#editor-title')).toHaveText('Editing TGT bilingual mock');

  const {exams:[published]} = await (await page.request.get(portal.url + '/api/catalogue')).json();
  const examURL = `${portal.url}/api/exam?id=${published.id}&revision=${published.revision}`;
  const {exam:before} = await (await page.request.get(examURL)).json();
  expect(before.durationMinutes).toBe(120);
  expect(before.questions).toHaveLength(150);
  expect(before.questions[0].question).toMatch(/^Item 2\./);
  expect(before.questions[1].translations.hi).toEqual(template.translations.hi);

  await page.getByRole('tab',{name:'Question bank'}).click();
  await page.getByLabel('Search questions').fill('Item 1.');
  await page.getByRole('button',{name:'Edit question',exact:true}).click();
  const form = page.locator('#bank-question-form');
  await expect(form.getByRole('textbox',{name:'Translated question',exact:true})).toHaveValue(template.translations.hi.question);
  await form.getByRole('radio',{name:'Option 1 is correct'}).check();
  await form.getByRole('textbox',{name:'Answer explanation',exact:true}).fill('Updated answer explanation.');
  await form.getByRole('button',{name:'Save question'}).click();
  await expect(form).toBeHidden();
  const {questions} = await (await page.request.get(portal.url + bankURL)).json();
  expect(questions.find(question => question.id === before.questions[1].id).correctAnswers).toEqual([template.options[0].id]);
  const {exam:after} = await (await page.request.get(examURL)).json();
  expect(after).toEqual(before);

  await page.getByRole('button',{name:'New question',exact:true}).click();
  await form.getByLabel('Section',{exact:true}).fill('Mathematics');
  await form.getByRole('combobox',{name:'Question type',exact:true}).selectOption('integer');
  await form.getByRole('textbox',{name:'Question',exact:true}).fill('What is $-2-3$?');
  await form.getByLabel('Correct value').fill('-5');
  await form.getByRole('textbox',{name:'Answer explanation',exact:true}).fill('Subtracting three from negative two gives negative five.');
  await form.getByLabel('Override exam marking for this question').check();
  await form.getByLabel('Incorrect deduction').fill('0.5');
  await form.getByRole('button',{name:'Save question'}).click();
  await expect(form).toBeHidden();
  const bank = await (await page.request.get(portal.url + bankURL)).json();
  expect(bank.questions.at(-1)).toMatchObject({section:'Mathematics',type:'integer',correctValue:-5,marking:{incorrect:-0.5}});
});

test('upgrades a live v1 library and separates Study progress by mode while offline', async ({page, context, portal}) => {
  test.setTimeout(60_000);
  const {createAttempt} = await import('../../src/domain/attempts.js');
  const exam = sampleExam();
  const correct = exam.questions[0].correctAnswers;
  const examId = exam.id;
  exam.durationMinutes = 10;
  const now = Date.now();
  const testAttempt = createAttempt(exam,{now:now - 120_000});
  delete testAttempt.mode;
  testAttempt.finishedAt = now - 60_000;
  testAttempt.answers[exam.questions[0].id] = correct;
  const drill = createAttempt(exam,{mode:'practice',subset:[exam.questions[0].id],now:now - 50_000});
  drill.finishedAt = now - 40_000;
  drill.answers[exam.questions[0].id] = [exam.questions[0].options.find(option => !correct.includes(option.id)).id];
  const active = createAttempt(exam,{now:now - 30_000});
  active.answers[exam.questions[0].id] = correct;
  const library = {version:1,theme:'dark',exams:[exam],attempts:[testAttempt,drill,active]};

  await page.clock.setFixedTime(now);
  await page.addInitScript(data => {
    if (!sessionStorage.getItem('legacy-seeded')) {
      localStorage.setItem('personal-exam-v1', JSON.stringify(data));
      sessionStorage.setItem('legacy-seeded','1');
    }
  },library);
  await page.goto(portal.url + '/#exam/' + active.id);
  await expect(page.locator('#answered-count')).toHaveText('1 of 5 answered');
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('#timer')).toHaveText('00:09:30');
  expect(await page.evaluate(() => localStorage.getItem('personal-exam-v1'))).toBeNull();
  const stored = await page.evaluate(async () => {
    const {openLocalStore} = await import('/src/public/local-store.js');
    return (await openLocalStore()).data;
  });
  expect(stored.attempts).toEqual(library.attempts);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve =>
      navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  await page.getByRole('button',{name:'Save & exit'}).click();
  await expect(page).toHaveURL(new RegExp('#detail/' + examId + '$'));
  await context.setOffline(true);
  await page.reload();
  await navigate(page,'My dashboard');
  const progress = page.getByRole('region',{name:'Study progress'});
  await expect(progress.getByText(/1 correct · 0 incorrect · 4 skipped/)).toBeVisible();
  await expect(progress.getByText('100%',{exact:true})).toBeVisible();
  await progress.getByRole('combobox',{name:'Attempt mode',exact:true}).selectOption('practice');
  await expect(progress.getByText('-0.25 / 1',{exact:true})).toBeVisible();
  await expect(progress.getByText('0%',{exact:true})).toBeVisible();
  await checkLayout(page);
  await checkAccessibility(page);
  await progress.getByRole('button',{name:'Review mistakes',exact:true}).click();
  await expect(page.getByLabel('Search topics')).toHaveValue(exam.questions[0].topic);
  await checkLayout(page);
  await checkAccessibility(page);

  await navigate(page,'Settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export full backup'}).click();
  const exported = JSON.parse(readFileSync(await (await download).path(),'utf8'));
  expect(exported.attempts.map(attempt => attempt.id)).toEqual(library.attempts.map(attempt => attempt.id));
  expect(exported.attempts.at(-1).deadline).toBe(active.deadline);
  await page.getByLabel('Restore backup').setInputFiles({
    name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(library))
  });
  await page.getByRole('dialog').getByRole('button',{name:'Restore backup'}).click();
  await expect(page.getByText('Backup restored.',{exact:true})).toBeVisible();
  await page.goto(portal.url + '/#exam/' + active.id);
  await expect(page.locator('#answered-count')).toHaveText('1 of 5 answered');
  await page.getByRole('radio',{name:/15 April 1948/}).check();
  await page.getByRole('button',{name:'Submit examination',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Submit exam',exact:true}).click();
  await expect(page.getByText('Test results',{exact:true})).toBeVisible();
  await navigate(page,'My dashboard');
  await progress.getByRole('combobox',{name:'Attempt mode',exact:true}).selectOption('practice');
  await progress.getByRole('button',{name:'Practice mistakes',exact:true}).click();
  await expect(page.locator('#answered-count')).toHaveText('0 of 1 answered');
  await expect(page.getByRole('timer',{name:'Time elapsed'})).toBeVisible();
});

test('failed IndexedDB migration keeps the original library recoverable', async ({page, portal}) => {
  const raw = JSON.stringify({version:1,exams:[],attempts:[{id:'orphan'}],theme:'dark'});
  await page.addInitScript(value => localStorage.setItem('personal-exam-v1',value),raw);
  await page.goto(portal.url);
  await expect(page.getByRole('heading',{name:'Cannot open local data'})).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('personal-exam-v1'))).toBe(raw);
  const pending = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download original stored data'}).click();
  expect(readFileSync(await (await pending).path(),'utf8')).toBe(raw);
});

test('stale IndexedDB writers cannot overwrite a newer update', async ({page, portal}) => {
  await page.goto(portal.url);
  await expect(page.getByRole('heading',{name:'No public exams yet'})).toBeVisible();
  const outcome = await page.evaluate(async () => {
    const {openLocalStore} = await import('/src/public/local-store.js');
    const first = await openLocalStore();
    const second = await openLocalStore();
    await first.update(db => { db.theme = 'dark'; },[]);
    try {
      await second.update(db => { db.theme = 'light'; },[]);
      return 'unexpected write';
    } catch (error) {
      await second.reload();
      return {message:error.message,theme:second.data.theme};
    }
  });
  expect(outcome).toMatchObject({message:expect.stringContaining('Data changed in another tab'),theme:'dark'});
});

async function seedPublished(request, portal) {
  const headers = {Origin:portal.url,'X-PE-Request':'1'};
  const post = async (endpoint,data) => {
    const response = await request.post(portal.url + '/api/' + endpoint,{headers,data});
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post('login',{username:'admin',password:portal.password});
  const category = await post('admin',{action:'saveCategory',catalogueRevision:0,name:'Science'});
  const destination = await post('admin',{action:'saveCategory',catalogueRevision:category.catalogue.revision,name:'Revision'});
  const exam = sampleExam();
  const record = await post('admin',{action:'saveExam',catalogueRevision:destination.catalogue.revision,
    categoryId:category.id,type:'mock_test',status:'published',exam});
  return {exam,record,destination:destination.id,post};
}

test('admin working drafts stay private and move with the live exam before publication',async ({page,portal}) => {
  test.setTimeout(80_000);
  const {exam,record,destination} = await seedPublished(page.request,portal);
  const catalogue = async () => (await page.request.get(portal.url + '/api/catalogue')).json();
  await page.goto(portal.url + '/admin/');
  await page.getByRole('button',{name:'Edit JSON',exact:true}).click();
  const editor = page.getByRole('tabpanel',{name:'Exam editor'});
  const revised = {...exam,title:'Revised science exam',durationMinutes:45};
  await editor.getByLabel('Examination JSON').fill(JSON.stringify(revised));
  await editor.getByLabel('Allow Practice mode').check();
  await editor.getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(editor.getByRole('heading',{name:'Editing Revised science exam'})).toBeVisible();
  expect((await catalogue()).exams[0]).toMatchObject({title:exam.title,revision:record.revision,practiceEnabled:false});
  const pendingBackup = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export catalogue backup'}).click();
  const backup = JSON.parse(readFileSync(await (await pendingBackup).path(),'utf8'));
  expect(backup.exams[0].exam.title).toBe(exam.title);
  expect(backup.exams[0].draft.exam.title).toBe(revised.title);

  await page.reload();
  const adminRow = page.locator('.admin-exam-card');
  await expect(adminRow.getByText('Working draft',{exact:true})).toBeVisible();
  await adminRow.getByRole('checkbox').check();
  await page.getByText('Move selected exams',{exact:true}).click();
  await page.getByRole('combobox',{name:'Destination category'}).selectOption({label:'Revision'});
  await page.getByRole('button',{name:'Review move'}).click();
  const move = page.getByRole('dialog',{name:'Move selected exams?'});
  await expect(move).toContainText('1 public listing and 1 working draft');
  await move.getByRole('button',{name:'Move exams'}).click();
  await expect(adminRow.getByText(/questions · Revision/)).toBeVisible();
  expect((await catalogue()).exams[0].categoryId).toBe(destination);

  await adminRow.getByRole('button',{name:'Edit JSON'}).click();
  await expect(editor.getByLabel('Examination JSON')).toHaveValue(/Revised science exam/);
  await expect(editor.getByRole('combobox',{name:'Category',exact:true})).toHaveValue(destination);
  await editor.getByRole('button',{name:'Publish exam',exact:true}).click();
  const review = page.getByRole('dialog',{name:'Publish examination?'});
  await expect(review.getByText(exam.title,{exact:true})).toBeVisible();
  await expect(review.getByText(revised.title,{exact:true})).toBeVisible();
  await expect(review.getByText('45 minutes · 5 questions',{exact:true})).toBeVisible();
  await expect(review.getByText('Practice available',{exact:true})).toBeVisible();
  await review.getByText('Preview proposed answer key',{exact:true}).click();
  await expect(review.getByRole('region',{name:'Examination answer preview'})).toBeVisible();
  await review.getByRole('button',{name:'Publish exam',exact:true}).click();
  await expect.poll(async () => (await catalogue()).exams[0].title).toBe(revised.title);
  expect((await catalogue()).exams[0].revision).not.toBe(record.revision);
});

async function cardGeometry(card) {
  return card.evaluate(async node => {
    await node.ownerDocument.fonts.ready;
    const frame = node.getBoundingClientRect();
    const position = selector => {
      const bounds = node.querySelector(selector).getBoundingClientRect();
      return [bounds.x - frame.x,bounds.y - frame.y,bounds.width,bounds.height].map(Math.round);
    };
    return {
      shape:[frame.width,frame.height].map(Math.round),
      title:position('h3'),
      actions:position('.actions'),
      marks:node.querySelector('.card-marking') ? position('.card-marking') : null
    };
  });
}

test('admin and public card banners preserve geometry and respect reduced motion',async ({page,context,portal}) => {
  test.setTimeout(80_000);
  const {exam,record} = await seedPublished(page.request,portal);
  const publicPage = await context.newPage();
  await publicPage.goto(portal.url);
  await page.goto(portal.url + '/admin/');
  const row = page.locator('.admin-exam-card');
  const card = publicPage.getByRole('article',{name:exam.title});
  await expect(row).toBeVisible();
  await expect(card).toBeVisible();
  await Promise.all([page.evaluate(() => document.fonts.ready),publicPage.evaluate(() => document.fonts.ready)]);
  const adminBefore = await cardGeometry(row);
  const publicBefore = await cardGeometry(card);
  const editor = page.getByRole('tabpanel',{name:'Exam editor'});
  const tab = label => page.getByRole('tab',{name:label,exact:true}).click();
  const publicMetadata = async () => (await (await page.request.get(portal.url + '/api/catalogue')).json()).exams[0];
  await row.getByRole('button',{name:'Edit JSON'}).click();
  await editor.getByRole('button',{name:'Use New label'}).click();
  await editor.getByText('Card preview',{exact:true}).click();
  await expect(editor.locator('#banner-preview-card .card-banner')).toHaveText('✦New');
  await editor.getByRole('button',{name:'Save banner',exact:true}).click();
  await expect.poll(async () => (await publicMetadata()).banner).toBe('New');
  await tab('Examinations');
  await expect(row.locator('.card-banner')).toHaveAttribute('title','New');
  expect(await cardGeometry(row)).toEqual(adminBefore);

  await publicPage.reload();
  await expect(card.locator('.card-banner')).toHaveAttribute('title','New');
  expect(await cardGeometry(card)).toEqual(publicBefore);

  const custom = 'New bilingual practice exam';
  await row.getByRole('button',{name:'Edit JSON'}).click();
  await editor.getByLabel('Banner text').fill(custom);
  await editor.getByRole('button',{name:'Save banner',exact:true}).click();
  await expect.poll(async () => (await publicMetadata()).banner).toBe(custom);
  expect((await publicMetadata()).revision).toBe(record.revision);
  await tab('Examinations');
  expect(await cardGeometry(row)).toEqual(adminBefore);

  await publicPage.reload();
  const label = card.locator('.card-banner');
  await expect(label).toHaveAttribute('title',custom);
  await expect(label).toHaveCSS('animation-iteration-count','2');
  if (publicPage.viewportSize().width === 320) {
    await expect(label.locator('.card-banner-label')).toHaveCSS('clip-path','inset(50%)');
  }
  expect(await cardGeometry(card)).toEqual(publicBefore);
  await publicPage.emulateMedia({reducedMotion:'reduce'});
  await expect(label).toHaveCSS('animation-name','none');
  await card.getByRole('button',{name:'Start test'}).click();
  await expect(publicPage.locator('#prepare-exam').getByText(custom,{exact:true})).toBeVisible();

  await row.getByRole('button',{name:'Edit JSON'}).click();
  await editor.getByRole('button',{name:'Clear label'}).click();
  await editor.getByRole('button',{name:'Save banner',exact:true}).click();
  await expect.poll(async () => (await publicMetadata()).banner).toBe('');
  await tab('Examinations');
  await expect(row.locator('.card-banner')).toHaveCount(0);
  expect(await cardGeometry(row)).toEqual(adminBefore);
  await publicPage.goto(portal.url);
  await publicPage.reload();
  await expect(card).toBeVisible();
  await expect(card.locator('.card-banner')).toHaveCount(0);
  expect(await cardGeometry(card)).toEqual(publicBefore);
  await checkLayout(publicPage);
});

test('admin recovery resumes after an interrupted import and maintains the recovered bank',async ({page,portal}) => {
  test.setTimeout(90_000);
  const {exam,record,post} = await seedPublished(page.request,portal);
  const bankUrl = portal.url + '/api/admin?questionBank=1';
  const question = {...exam.questions[0],language:'en'};
  const backup = {
    version:2,categories:[{id:'science',name:'SCIENCE'}, {id:'mechanics',name:'Mechanics',parentId:'science'}],
    exams:[
      {metadata:{categoryId:'science',type:'mock_test'},exam},
      {metadata:{categoryId:'mechanics',type:'mock_test',banner:'New'},exam:{...exam,title:'Recovered mechanics'}},
      {metadata:{categoryId:'mechanics',type:'mock_test'},exam:{...exam,title:'Recovered revision'}}
    ],
    questionBank:{revision:1,questions:[question]}
  };
  await page.goto(portal.url + '/admin/');
  await page.getByRole('tab',{name:'Backup & restore'}).click();
  const recovery = page.getByRole('tabpanel',{name:'Backup & restore'});
  await recovery.getByLabel('Administration backup file').setInputFiles({
    name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))
  });
  await recovery.getByRole('button',{name:'Preview recovery'}).click();
  await expect(recovery).toContainText('2 exams to recover as drafts · 1 exact match');
  expect((await (await page.request.get(portal.url + '/api/admin')).json()).exams).toHaveLength(1);

  let recoveries = 0;
  await page.route('**/api/admin',route => {
    if (route.request().method() === 'POST' && route.request().postDataJSON()?.action === 'recoverExam' && ++recoveries === 2) {
      return route.fulfill({status:503,json:{error:'Temporary recovery failure'}});
    }
    return route.continue();
  });
  async function apply() {
    await recovery.getByRole('button',{name:'Recover from backup'}).click();
    await page.getByRole('dialog',{name:'Recover from backup?'}).getByRole('button',{name:'Recover content'}).click();
  }
  await apply();
  await expect(recovery.locator('#recovery-status')).toContainText('Recovery paused');
  await recovery.getByRole('button',{name:'Preview recovery'}).click();
  await expect(recovery).toContainText('1 exam to recover as drafts · 2 exact matches');
  await apply();
  await expect(recovery.locator('#recovery-status')).toContainText('Recovery complete');
  const data = await (await page.request.get(portal.url + '/api/admin')).json();
  expect(data.exams.map(item => [item.title,item.status])).toEqual([
    [exam.title,'published'],['Recovered mechanics','draft'],['Recovered revision','draft']
  ]);
  expect(data.exams[0].revision).toBe(record.revision);
  expect(data.exams[1].banner).toBe('New');

  const bank = await (await page.request.get(bankUrl)).json();
  await post('admin?questionBank=1',{action:'saveBankQuestion',bankRevision:bank.revision,question:bank.questions[0]});
  await page.getByRole('tab',{name:'Question bank'}).click();
  const panel = page.getByRole('tabpanel',{name:'Question bank'});
  await expect(panel.locator('#bank-status')).toContainText('2 of 2 questions');
  await panel.getByText('Maintain bank questions',{exact:true}).click();
  await panel.getByRole('button',{name:'Find exact duplicates'}).click();
  await expect(panel.locator('#bank-duplicates')).toContainText(bank.questions[0].id);
  await panel.getByRole('button',{name:'Review duplicate removal'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Remove duplicates'}).click();
  await expect(panel.locator('#bank-status')).toContainText('1 of 1 questions');
  await panel.getByRole('button',{name:'Select visible',exact:true}).click();
  await panel.getByRole('combobox',{name:'Field to change'}).selectOption('topic');
  await panel.getByLabel('New topic').fill('Recovered topic');
  await panel.getByRole('button',{name:'Review label change'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Apply label change'}).click();
  await expect(panel.locator('#bank-list')).toContainText('Recovered topic');
  const finalBank = await (await page.request.get(bankUrl)).json();
  expect(finalBank.questions.map(({id,topic}) => [id,topic])).toEqual([[bank.questions[0].id,'Recovered topic']]);
  await checkLayout(page);
  await checkAccessibility(page);
});

async function illustration(page, type = 'image/png', width = 480) {
  return page.evaluate(({type,width}) => {
    const canvas = Object.assign(document.createElement('canvas'),{width,height:120});
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0,0,width,120);
    context.fillStyle = '#17316a';
    context.fillRect(10,80,width*.2,30);
    context.fillRect(width*.3,50,width*.2,60);
    context.fillRect(width*.6,10,width*.2,100);
    return canvas.toDataURL(type).split(',')[1];
  },{type,width});
}

const fileFor = (base64,type = 'image/png') => ({
  name:type === 'image/jpeg' ? 'figure.jpg' : type === 'image/webp' ? 'figure.webp' : 'figure.png', mimeType:type, buffer:Buffer.from(base64,'base64')
});

test('admin authors image questions with a rendered equation preview and copies them into an exam',async ({page,portal}) => {
  test.setTimeout(120_000);
  const {record} = await seedPublished(page.request,portal);
  const csp = JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url),'utf8')).headers
    .find(entry => entry.source.startsWith('/admin')).headers.find(header => header.key === 'Content-Security-Policy').value;
  await page.addInitScript(() => {
    window.policyViolations = [];
    document.addEventListener('securitypolicyviolation',event => window.policyViolations.push(event.violatedDirective));
  });
  await page.route('**/admin/',async route => {
    const response = await route.fetch();
    await route.fulfill({response,headers:{...response.headers(),'content-security-policy':csp}});
  });
  const png = await illustration(page,'image/png',2400);
  const jpeg = await illustration(page,'image/jpeg');
  const webp = await illustration(page,'image/webp');
  await page.goto(portal.url + '/admin/');
  await page.getByRole('tab',{name:'Question bank'}).click();
  await page.getByRole('button',{name:'New question',exact:true}).click();
  const form = page.locator('#bank-question-form');
  await form.getByRole('textbox',{name:'Section',exact:true}).fill('Mathematics');
  await form.getByRole('textbox',{name:'Question',exact:true}).fill('Find $x$ if $$2x+3=7$$.');
  await form.getByRole('textbox',{name:'Option 1',exact:true}).fill('$x=2$');
  await form.getByRole('textbox',{name:'Option 2',exact:true}).fill('$x=4$');
  await form.getByRole('radio',{name:'Option 1 is correct'}).check();
  await form.getByRole('textbox',{name:'Answer explanation',exact:true}).fill('Subtract $3$ and divide by $2$.');
  await form.getByText('Question images',{exact:true}).click();
  await form.getByLabel('Add question image').setInputFiles(fileFor(png));
  const bankFigure = form.locator('[data-figure-row]');
  await expect(bankFigure).toHaveCount(1);
  await bankFigure.getByLabel('Alt text',{exact:true}).fill('Three sample bars');
  await bankFigure.getByRole('combobox',{name:'Placement'}).selectOption('option:b');
  await bankFigure.getByLabel('Caption',{exact:true}).fill('Graph for $x=4$');
  await form.getByRole('button',{name:'Add translation',exact:true}).click();
  await form.getByRole('textbox',{name:'Translated question',exact:true}).fill('$2x+3=7$ में $x$ ज्ञात करें।');
  await form.getByRole('textbox',{name:'Translated option 1',exact:true}).fill('$x=2$');
  await form.getByRole('textbox',{name:'Translated option 2',exact:true}).fill('$x=4$');
  await bankFigure.getByText('Figure text · hi',{exact:true}).click();
  await bankFigure.getByLabel('Translated alt text').fill('तीन स्तंभ');
  await form.getByRole('button',{name:'Preview question',exact:true}).click();
  const preview = form.locator('[data-bank-preview]');
  await expect(preview.locator('mjx-container').first()).toBeVisible();
  await expect(preview.getByRole('img',{name:'Three sample bars'})).toBeVisible();
  await expect.poll(() => preview.getByRole('img').evaluate(img => img.naturalWidth)).toBe(2048);
  await preview.getByRole('combobox',{name:'Question language'}).selectOption('hi');
  await expect(preview.getByRole('img',{name:'तीन स्तंभ'})).toBeVisible();
  await form.getByRole('button',{name:'Save question',exact:true}).click();
  await expect(form).toBeHidden();

  await page.getByRole('button',{name:'Select visible',exact:true}).click();
  await page.getByRole('button',{name:'Add selected to exam editor'}).click();
  const editor = page.getByRole('tabpanel',{name:'Exam editor'});
  const data = editor.getByLabel('Examination JSON');
  const draft = JSON.parse(await data.inputValue());
  expect(draft.questions[0].figures[0]).toMatchObject({placement:'option',optionId:'b',alt:'Three sample bars'});
  await editor.getByText('Question images',{exact:true}).click();
  const files = editor.locator('#exam-figure-fields');
  const figure = files.locator('[data-figure-row]');
  await expect(figure.getByLabel('Alt text',{exact:true})).toHaveValue('Three sample bars');
  await figure.getByLabel('Replace image').setInputFiles(fileFor(jpeg,'image/jpeg'));
  await expect(figure.getByRole('img')).toHaveAttribute('src',/^data:image\/jpeg/);
  await files.getByLabel('Add question image').setInputFiles(fileFor(webp,'image/webp'));
  await expect(figure.nth(1).locator('img')).toHaveAttribute('src',/^data:image\/webp/);
  await files.getByRole('button',{name:'Remove figure 2'}).click();
  await expect(figure).toHaveCount(1);
  await editor.getByRole('textbox',{name:'Exam title',exact:true}).fill('Equations with a diagram');
  await editor.getByRole('combobox',{name:'Category',exact:true}).selectOption(record.catalogue.exams[0].categoryId);
  await editor.getByRole('button',{name:'Validate & preview'}).click();
  await expect(editor.locator('#preview-output mjx-container').first()).toBeVisible();
  await editor.getByRole('button',{name:'Publish exam',exact:true}).click();
  const confirm = page.getByRole('dialog',{name:'Publish examination?'});
  await confirm.getByText('Preview proposed answer key',{exact:true}).click();
  await expect(confirm.locator('mjx-container').first()).toBeVisible();
  await confirm.getByRole('button',{name:'Publish exam',exact:true}).click();
  await expect(editor.getByRole('heading',{name:'Editing Equations with a diagram'})).toBeVisible();
  const {exams} = await (await page.request.get(portal.url + '/api/catalogue')).json();
  const published = exams.find(exam => exam.title === 'Equations with a diagram');
  const media = await (await page.request.get(`${portal.url}/api/exam?id=${published.id}&revision=${published.revision}`)).json();
  expect(media.exam.questions[0].figures[0]).toMatchObject({mimeType:'image/jpeg',placement:'option',optionId:'b'});
  expect(media.exam.questions[0].figures).toHaveLength(1);
  expect(await page.evaluate(() => window.policyViolations)).toEqual([]);
  await checkLayout(page);
});

test('illustrated objective exams retain localized images offline and in printed papers',async ({page,context,portal}) => {
  test.setTimeout(100_000);
  const {record,post} = await seedPublished(page.request,portal);
  const base = sampleExam();
  const picture = {mimeType:'image/png',base64:await illustration(page)};
  const history = base.questions[0];
  history.figures = [
    {...picture,id:'map',placement:'question',alt:'Historical map',caption:'Map of the region'},
    {...picture,id:'option',placement:'option',optionId:history.correctAnswers[0],alt:'Chronology chart'},
    {...picture,id:'solution',placement:'explanation',alt:'Solution diagram'}
  ];
  history.translations.hi.figureText = {map:{alt:'ऐतिहासिक नक्शा',caption:'क्षेत्र का नक्शा'}};
  const numeric = {
    id:'calc',type:'integer',section:'Mathematics',question:'Evaluate $$\\frac{12}{3}$$.',
    explanation:'The value is $4$.',correctValue:4
  };
  const exam = {...base,id:'illustrated',title:'Illustrated practice paper',questions:[numeric,history],shuffleOptions:true};
  await post('admin',{action:'saveExam',catalogueRevision:record.catalogue.revision,categoryId:record.catalogue.exams[0].categoryId,
    type:'mock_test',status:'published',exam});
  await page.addInitScript(() => {
    window.printedPapers = [];
    window.print = () => {
      const paper = document.querySelector('.print-paper');
      window.printedPapers.push({
        images:[...paper.querySelectorAll('img')].map(image => [image.alt,image.naturalWidth]),
        math:paper.querySelectorAll('mjx-container').length
      });
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.goto(portal.url);
  const card = page.getByRole('article',{name:exam.title,exact:true});
  await card.getByRole('button',{name:'Start test'}).click();
  await page.locator('#prepare-exam').getByRole('button',{name:'Start test'}).click();
  await expect(page.locator('.question-text mjx-container')).toBeVisible();
  await page.getByLabel('Enter an integer').fill('4');
  await page.getByRole('button',{name:'Save & next'}).click();
  await expect(page.getByRole('img',{name:'Historical map'})).toBeVisible();
  const option = page.locator('.option').filter({has:page.locator(`input[value="${history.correctAnswers[0]}"]`)});
  await expect(option.getByRole('img',{name:'Chronology chart'})).toBeVisible();
  await expect(page.getByRole('img',{name:'Solution diagram'})).toHaveCount(0);
  await page.getByRole('button',{name:/Switch to Hindi/}).click();
  await expect(page.getByRole('img',{name:'ऐतिहासिक नक्शा'})).toBeVisible();
  await expect(page.getByText('क्षेत्र का नक्शा',{exact:true})).toBeVisible();
  await option.getByRole('radio').check();
  await checkLayout(page);
  await checkAccessibility(page);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve =>
      navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('img',{name:'ऐतिहासिक नक्शा'})).toBeVisible();
  await expect(option.getByRole('radio')).toBeChecked();
  await page.getByRole('button',{name:'Submit exam',exact:true}).click();
  await page.getByRole('dialog',{name:'Submit examination?'}).getByRole('button',{name:'Submit exam',exact:true}).click();
  await expect(page.locator('.results-stats')).toContainText('2 / 2');
  await page.getByRole('tab',{name:'Answer review'}).click();
  await expect(page.getByRole('img',{name:'Solution diagram'})).toBeVisible();
  await page.getByRole('button',{name:'Question paper PDF'}).click();
  await expect.poll(() => page.evaluate(() => window.printedPapers.length)).toBe(1);
  await page.getByRole('button',{name:'Answer key PDF'}).click();
  await expect.poll(() => page.evaluate(() => window.printedPapers.length)).toBe(2);
  const [paper,key] = await page.evaluate(() => window.printedPapers);
  expect(paper.images).toEqual([['ऐतिहासिक नक्शा',480],['Chronology chart',480]]);
  expect(key.images).toEqual([...paper.images,['Solution diagram',480]]);
  expect(paper.math).toBeGreaterThan(0);

  await navigate(page,'Settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export full backup'}).click();
  const backup = await (await download).path();
  const saved = JSON.parse(readFileSync(backup,'utf8'));
  expect(saved.exams[0].questions[1].figures).toEqual(history.figures);
  await page.getByLabel('Restore backup').setInputFiles(backup);
  await page.getByRole('dialog').getByRole('button',{name:'Restore backup'}).click();
  await expect(page.getByText('Backup restored.',{exact:true})).toBeVisible();
});
