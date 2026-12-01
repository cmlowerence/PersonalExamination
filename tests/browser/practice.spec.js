import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {test as base, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const sample = fileURLToPath(new URL('../../examples/sample-exam.json', import.meta.url));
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
  const previousTitle = await title.inputValue();
  await title.fill('   ');
  await page.getByRole('button', {name:'Generate prompt'}).click();
  await expect(page.getByRole('alert')).toContainText('Enter an examination title.');
  await expect(title).toBeFocused();
  await title.fill(previousTitle);
  await page.getByRole('button', {name:'Generate prompt'}).click();
  await expect(page.getByLabel('Generated prompt')).not.toHaveValue('');
  await checkLayout(page);
});

test('private import, keyboard answers, offline resume and review', async ({page, context, portal}) => {
  await page.goto(portal.url);
  await page.getByRole('button', {name:'Load sample exam'}).click();
  await page.getByRole('button', {name:'Validate JSON'}).click();
  await expect(page.locator('#validation')).toContainText('5 questions');
  await checkAccessibility(page);
  await page.getByRole('button', {name:'Import examination'}).click();
  await page.getByRole('button', {name:'Start new attempt'}).click();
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
  await page.getByLabel('Filter answers').selectOption('flagged');
  await expect(page.locator('.review-card:visible')).toHaveCount(1);
  await checkLayout(page);
  await checkAccessibility(page);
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
  await page.getByRole('button', {name:'Start new attempt'}).click();
  await page.getByRole('button', {name:'Submit examination'}).click();
  const confirmation = page.getByRole('dialog', {name:'Submit examination?'});
  await expect(confirmation).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(confirmation).toBeHidden();
  await expect(page.getByText('Time expired · Results')).toBeVisible();
  await expect(page.locator('.feedback-status')).toHaveText('Time expired. Exam submitted.');
  await expect(page.locator('main')).toBeFocused();
});

test('publish a draft, filter the public card and start the published exam', async ({page, portal}) => {
  await page.goto(portal.url + '/admin/');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill(portal.password);
  await page.getByRole('button', {name:'Sign in'}).click();
  await page.getByLabel('Category name').fill('General studies');
  await page.getByRole('button', {name:'Save category'}).click();
  await expect(page.locator('#categories')).toContainText('General studies');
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
  await page.getByRole('button', {name:'Save draft'}).click();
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
  await page.getByRole('button', {name:'Sign out'}).click();
  await expect(page.getByRole('button', {name:'Sign in'})).toBeVisible();
  await page.getByRole('link', {name:'Public site'}).click();
  const card = page.getByRole('article');
  await expect(card).toContainText('5 questions');
  await expect(card).toContainText('10 min');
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
  await card.getByRole('button', {name:'Start exam'}).click();
  await expect(feedback).toContainText('This examination is no longer available.');
  await expect(feedback).toBeInViewport();
  await expect(page.locator('.catalogue-count')).toHaveText('1 exam');
  await page.getByRole('button', {name:'Dismiss notification'}).click();
  await card.getByRole('button', {name:'Start exam'}).click();
  await expect(page.locator('#answered-count')).toContainText('0 of 5 answered');
});
