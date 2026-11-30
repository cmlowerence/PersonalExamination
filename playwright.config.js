import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  use: {browserName: 'chromium', screenshot: 'only-on-failure'},
  projects: [
    {name: 'phone', use: {viewport: {width: 320, height: 700}, hasTouch: true}},
    {name: 'tablet', use: {viewport: {width: 768, height: 1024}, hasTouch: true}},
    {name: 'desktop', use: {viewport: {width: 1440, height: 1000}}}
  ]
});
