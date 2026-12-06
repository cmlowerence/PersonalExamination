import test from 'node:test';
import assert from 'node:assert/strict';
import {frontend} from '../scripts/frontend.mjs';

test('frontend manifest includes nested browser modules and excludes private files from offline caching', () => {
  const {paths,workerSource} = frontend();
  const assets = JSON.parse(workerSource.match(/const ASSETS = (\[[\s\S]*?\]);/)[1]);

  for (const file of ['index.html','src/public/app.js','src/domain/exams.js','src/styles/site.css',
    'assets/fonts/manrope-latin-wght-normal.woff2','assets/math/config.js','examples/sample-exam.json','exam.schema.json']) {
    assert.ok(assets.includes('./' + file),file);
  }
  for (const asset of assets.slice(1)) assert.ok(paths.has(asset.slice(2)),asset);
  for (const file of ['admin/index.html','src/admin/app.js','src/admin/editor.js']) {
    assert.ok(paths.has(file),file);
    assert.ok(!assets.includes('./' + file),file);
  }
  for (const privatePath of ['.env.example','server.mjs','lib/auth.js','api/admin.js','scripts/credentials.mjs']) {
    assert.ok(!paths.has(privatePath),privatePath);
  }
});
