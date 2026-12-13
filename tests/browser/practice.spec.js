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
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('personal-exam-v1')).attempts.length)).toBe(0);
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
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('personal-exam-v1')).attempts.length)).toBe(0);
  await page.getByRole('button',{name:'Start test',exact:true}).click();
  await expect(page.getByRole('timer',{name:'Time remaining'})).toBeVisible();
});
