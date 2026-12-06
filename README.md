# Personal Exam v1.2.0

A free-to-browse examination portal and private exam player. One admin publishes JSON feeders, and visitors can practice without an account. Attempt data stays in the visitor's browser. This release accepts existing v1.0 exam JSON and local backups.

## Languages, card settings, and PDFs

Set an optional exam-level `language` such as `en` or `hi`. For individual questions you can set `language` to override it. Use `translations` keyed by language code, with a translated `question`, `passage` when present, and `options` keyed by the original option IDs. Translated `explanation` and `optionExplanations` are optional. For questions that test a language, set `languageLocked` to `true` and keep the original wording. The sample exam shows both English and Hindi text.

In the admin Exam editor, set up to two badges and a display order for the public card. Lower numbers appear first in Recommended order. Save card details updates an existing listing without changing its exam revision. The app calculates correct marks and any deductions from the exam, including question-level overrides.

The Question timing results tab shows recorded time for each question and adds time from revisits. Timing pauses when the quiz is hidden, when you leave the quiz, or when the submission dialog is open. The exam deadline continues to run. Exports include milliseconds in each result row. A dash indicates a question with no recorded time.

Use Question paper PDF or Answer key PDF from exam details or answer review, then select Save as PDF in the browser print dialog. From answer review the PDFs use the question and option order of that attempt. The AI prompt generator also offers an option to request two separate PDFs from the AI tool.

## Upgrade the existing repository safely

1. Export a V1 local-data backup (Settings → Export backup) and keep it separately. Preview deployments use a different origin and will not see production browser storage.
2. In your existing PersonalExamination repository, run `git status` and commit/stash your own changes before switching branches. Run `git switch main`, `git pull --ff-only`, `git switch -c v2` (if v2 already exists, use `git switch v2`).
3. Extract **PersonalExam-v2-upgrade.zip** and copy the contents of `PersonalExam-v2-upgrade/` into the repository root, allowing overwrite of the named files. Do NOT replace the `.git` directory. Do not copy any local `.env` into Git.
4. Run `npm test`, `npm run build` and `npm start` with Node 22 LTS. No dependency installation is necessary for local mock mode or these tests. Run `npm install` before committing to generate `package-lock.json` on your machine (the registry was not reachable in the build environment). Commit the lockfile too.
5. `git add .`, `git commit -m "Add public examination catalogue and admin portal"`, `git push -u origin v2`. Use the Vercel Preview deployment; don't merge until it passes the cloud checks below.

## Local development (no cloud account required)

`npm start` launches http://localhost:4173/ and logs a temporary admin password for username `admin`. Open http://localhost:4173/admin/index.html to log in. The local server uses an **in-memory simulation**, not Blob, and resets its catalogue when restarted. It does not send any local test data to Vercel. Visitor attempts use normal browser storage. Use `PORT` to choose a different port if occupied. Local HTTP uses a non-Secure session cookie; cloud deployments always use Secure cookies.

## Browser tests

With Node 22, run `npm ci`, `npx playwright install chromium`, then `npm run test:ui`.
The suite starts an isolated in-memory portal and checks the catalogue, admin publishing,
offline practice, keyboard navigation and automated accessibility at phone, tablet and desktop sizes.
Use `npm test` for the engine and portal tests and `npm run build` for the static frontend.

## Configure Vercel (once)

- Vercel → project → Storage → Create Database/Store → Blob → **Private** access. Connect the store to the project; enable Preview and Production environments, and use the generated `BLOB_READ_WRITE_TOKEN` (or the connected OIDC store configuration). Do not paste it into code. A public Blob store is not compatible with this build.
- Run `npm run credentials` on your computer. It prints a generated strong login password, its scrypt hash, and a random session secret. Keep the password in a password manager. In Vercel → Settings → Environment Variables add `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, and `SESSION_SECRET` (Preview and Production as appropriate). **Do not** add `ADMIN_PASSWORD` to Vercel; that is the password you enter in the login form. Do not share credentials or commit them. Separate preview/production credentials are recommended. If changing the hash or session secret, existing sessions become invalid.
- V2 `vercel.json`: Framework Preset Other; Install `npm install`; Build `npm run build`; Output Directory `dist`; Root directory repo root; Node 22.x. Remove any old overrides in Settings that conflict with these values. The build copies only public frontend assets; functions are in root `api/` and backend code in `lib/`. Keep frontend output directory `dist`, not `.`.
- Configure **Firewall → Configure → New Rule**: request path equals `/api/login`, rate limit by IP, fixed window 60 seconds, maximum 5 requests, action 429. Review and publish the rule. The in-code limiter is only a warm-instance secondary throttle; configure the Vercel rule before public use. Review Vercel usage limits and plan eligibility (Hobby is non-commercial). See https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting.
- Redeploy the preview after saving environment variables and settings. `VERCEL_ENV=production` writes to `production/`; other Vercel deployments use `preview/` in the private store. Preview content is deliberately separate from production (even when both environments share the same Blob store). Create/publish production categories and exams separately after release.

## Acceptance checks on Vercel Preview

- `/api/catalogue` returns a JSON object with `revision`, `categories`, and `exams` (initially empty). `/api/admin` when signed out returns 401. No credentials are visible in any frontend file.
- `/admin/index.html`: incorrect password is rejected; correct password signs in. Create category `HP Exams`, then subcategory `Patwari`. Upload `examples/sample-exam.json`; validate and preview all answers. Save as draft. Verify an unauthenticated public browser cannot see or retrieve it. Publish it and check Explore. Try category and test-type filters and search.
- Start sample exam from public catalogue, answer, refresh, submit, check explanations, and retry. Use My tests and My dashboard to revisit saved exams. Edit published content in admin; the new version downloads with a different local ID, leaving earlier history unchanged. Unpublish and confirm it disappears for new visitors; existing local copies still work.
- Check logout; test private admin endpoints in an incognito session (401). Check that cross-origin POSTs return 403. Test category deletion only when empty. Download the admin catalogue backup and verify it includes all exam JSON. Test offline attempts after the PWA has installed. Confirm the admin and API are never served from service-worker caches.
- Verify old production V1 exams and attempts remain on the same origin after merging, then force-refresh if an old service worker serves V1. To clear only PWA caches use DevTools Application → Service Workers → Unregister and Cache Storage → remove `personal-exam-shell-*`; **do not clear LocalStorage or all site data**.

## Publishing workflow

Create a category (optionally a subcategory) → New exam → paste JSON or choose file → Validate & preview → select category and type → Save draft or Publish. Public catalogue includes only categories containing published exams. Edit JSON changes exam content and creates a revision; status controls publish/unpublish independently. Saving an edited published exam as draft intentionally unpublishes it. Duplicate creates a distinct server exam. Admin can rename/reorder/delete empty categories and download individual feeders or export a complete catalogue backup. Backup restoration currently means recreating categories and reimporting feeders manually.

## Design and limitations

- The existing exam engine and schema are unchanged. Old V1 data remains on the same origin; preview origins have independent LocalStorage. LocalStorage quota still limits saved visitor exams. Export visitor backups periodically.
- All Blob data is private. Server APIs expose only published metadata/content; they check publication status before returning JSON. Client-side grading necessarily exposes answer keys to visitors who inspect downloaded JSON. Not for official proctored exams.
- Each catalogue edit uses optimistic concurrency and private Blob ETag conditional writes. Each exam revision is immutable. Removing an exam hides it from the catalogue and public API; its old physical Blob revisions remain for recovery and can consume storage. Manually clean unreferenced revisions in the Vercel Storage dashboard after backing up; do not delete active paths. A conflicting upload may leave an orphaned revision. Previously saved public copies cannot be remotely revoked.
- Admin login uses scrypt, signed eight-hour HttpOnly SameSite=Strict Secure cookies (except localhost), origin and custom-header checks, server-side admin authorization, and a warm-instance throttle. Logout clears the browser cookie; a stolen token remains valid until expiry or credential/secret rotation. Vercel WAF is needed for cross-instance throttling.
- One administrator, no analytics/visitor authentication, no user accounts or AI API. Public content downloads only on demand; no per-question API requests. Catalogue and exam requests are uncached at HTTP level for fresh publication state; they count toward Blob and Function usage. Hobby is intended for personal non-commercial usage and free only within included limits.
- Server request limit 3.5 MB (Vercel's function payload cap is larger). Browser private JSON importer retains its V1 size limit. Text-only quiz feeders are supported, math rendering is preserved.
- Admin preview uses plain text for JSON content (no untrusted HTML). Math renders in the actual examination player. Admin edit is a JSON editor, not a separate visual per-question form.
- `npm test` passed 21 tests in the creation environment, including V1 engine, local HTTP authorization/publication/validation, credential session checks and simulated optimistic concurrency. `npm run build` and JS syntax checks passed. Real Blob SDK installation and live deployment could not be tested due to unavailable npm DNS and no cloud credentials. Browser automation was blocked by managed Chromium policy. Complete the Preview checks before production.

## Useful commands

```
npm start
npm test
npm run build
npm run credentials
npm install
```

Official docs: https://vercel.com/docs/vercel-blob/private-storage ; https://vercel.com/docs/vercel-blob/using-blob-sdk ; https://vercel.com/docs/functions/runtimes/node-js .
