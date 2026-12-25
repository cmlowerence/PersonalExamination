# Personal Exam v1.3.2

A free-to-browse examination portal and private exam player. One admin publishes JSON feeders, and visitors can take exams without an account. Attempt data stays in the visitor's browser. This release accepts existing v1.0 exam JSON and local backups.

## Test and Practice modes

- From Explore, **Start test** opens the exam overview with its description, duration, question count, and marks. The timer starts only after the examinee chooses **Start test** on that page. An eligible exam also offers **Start practice** there.
- **Test** follows the feeder's duration, including untimed tests, and reveals the answer review after submission.
- **Practice** has no deadline. After entering a valid response, use **Check answer** to see the result and available explanations. You can revise your response and check it again. Submitting either mode saves the score and identifies the mode in attempt history.
- Published exams start with Test mode. Select **Allow Practice mode** in the admin editor and save the card details to add a **Practice available** badge and a separate start button. Personal imports offer both modes. Saved public copies carry their last known setting and can be used offline. The app checks the current setting when starting an online Practice attempt for a still-published copy of the same revision.
- Finish an in-progress attempt before starting another mode for the same exam. Attempts created before v1.2.3 appear as Test attempts.

## Study progress

Open **My dashboard → Study progress** to view score history and topic accuracy. Choose **Test** or **Practice** and optionally select an exam. Each completed attempt contributes only the questions it included. Accuracy is correct answers divided by answered questions. The correct, incorrect and skipped counts appear alongside it. Lower-accuracy topics appear first.

Where the mistake notebook still has entries, **Review mistakes** opens the relevant exam and topic. **Practice mistakes** starts an untimed drill for eligible exams, using the same Practice permission as the notebook. Progress is calculated from saved attempts and works offline.

## Mistake notebook

Open **Mistake notebook** from navigation or an attempt's results. It groups incorrect, unanswered, and flagged questions from completed attempts by topic. The latest submitted result for each question controls its entry. A correct, unflagged answer clears the entry, and a question outside a later practice set keeps its previous result.

Filter by topic, exam, or status. **Review answer** opens the corresponding answer review. **Practice questions** starts an untimed set for the selected topic and exam when the exam allows Practice. Saved attempts supply the notebook, so it works offline and is included in browser backups. Student attempt history stays in their browser.

In the admin Exam editor, **Validate & preview** shows notebook topic coverage. Edit a question's `topic` in the JSON, or use **Notebook topics → Fill missing topics** to fill blank topics together. The section name serves as the fallback. Publishing the edited feeder applies the labels to its new revision. **Allow Practice mode** controls both the start-screen option and topic drills for published exams.

## Languages, card settings, and PDFs

Set an optional exam-level `language` such as `en` or `hi`. For individual questions you can set `language` to override it. Use `translations` keyed by language code, with a translated `question`, `passage` when present, and `options` keyed by the original option IDs. Translated `explanation` and `optionExplanations` are optional. For questions that test a language, set `languageLocked` to `true` and keep the original wording. The sample exam shows both English and Hindi text.

In the admin Exam editor, set up to two custom badges and a display order for the public card. Lower numbers appear first in Recommended order. **Save card details** updates the listing and its Practice setting without creating a content revision. The app calculates correct marks and any deductions from the exam, including question-level overrides.

The Question timing results tab shows recorded time for each question and adds time from revisits. Question timing pauses when the quiz is hidden, when you leave the quiz, or when the submission dialog is open. A timed Test deadline continues to run. Exports include milliseconds in each result row. A dash indicates a question with no recorded time.

Use Question paper PDF or Answer key PDF from exam details or answer review, then select Save as PDF in the browser print dialog. From answer review the PDFs use the question and option order of that attempt. The AI prompt generator also offers an option to request two separate PDFs from the AI tool.

## Equations and question images

Use `$...$` for inline equations and `$$...$$` for a displayed equation in a question, passage, choice, or explanation. In JSON, escape each LaTeX backslash as `\\`. For example, `"question": "Evaluate $\\frac{12}{3}$."` can use an integer answer of `4`. **Validate & preview** in the exam editor and **Preview question** in the bank render equations with MathJax.

Open **Question images** in the exam editor or question bank. Choose a PNG, JPEG, or still WebP. The editor resizes and compresses uploads, shows the resulting size, and lets you place the image by a passage, question, choice, or explanation. Add alt text that describes the figure and an optional caption. Translations can supply their own alt text and captions for the same image.

For JSON import, each question can include a `figures` array. Each figure has `id`, `placement` (`question`, `passage`, `option`, or `explanation`), `mimeType`, `base64`, `alt`, and an optional `caption`. An option figure also requires that option's original `optionId`. Use `translations.<language>.figureText.<figure-id>` for translated `alt` and `caption`. Image data is standard base64 without a data URL prefix. Each image can use up to 512 KiB and 2048 pixels per edge. The complete admin request and question bank each have a 3.5 MB limit. APNG and animated WebP are excluded from the feeder format.

Embedded figures travel with copied questions, published revisions, offline exams, and backups. Question-paper PDFs include the passage, prompt, and choice figures. Answer-key PDFs also include explanation figures.

## Source layout

| Path | What to edit there |
| --- | --- |
| `src/domain/` | Exam JSON validation, language switching, scoring, attempt timing, backups and prompt generation. The browser and API share these rules. |
| `src/public/` | Visitor routes, local storage, catalogue, quiz, imports, results and PDF workflows. Page markup is in `src/public/views/`. |
| `src/admin/` | Admin session, catalogue requests, exam and category editors. Form and preview markup is in `src/admin/views/`. |
| `src/browser/components/` | Reusable cards, tabs, feedback, language controls and HTML helpers. |
| `src/styles/` and `assets/` | Stylesheets grouped by feature, fonts and MathJax. The admin page has its own additional stylesheet. |
| `api/` and `lib/` | Vercel endpoint entry points, request handling, authentication, catalogue rules and storage adapters. |
| `scripts/frontend.mjs` | The asset list shared by the local server and static build. The public assets in this list define the offline cache. |
| `tests/` | Node tests and Playwright workflows. |

Use `npm run build` to produce `dist/` for static hosting. The build generates `sw.js` from `scripts/service-worker.js`. Run `npm start` to test the public and admin pages together with a local API.

## Local development (no cloud account required)

`npm start` launches http://localhost:4173/ and logs a temporary admin password for username `admin`. Open http://localhost:4173/admin/index.html to log in. The local server uses an **in-memory simulation** of Blob. Its catalogue and question bank reset when restarted. It does not send any local test data to Vercel. Visitor attempts use normal browser storage. Use `PORT` to choose a different port if occupied. Local HTTP uses a non-Secure session cookie; cloud deployments always use Secure cookies.

## Browser tests

With Node 22, run `npm ci`, `npx playwright install chromium`, then `npm run test:ui`.
The suite starts an isolated in-memory portal and checks bank-to-exam publishing, legacy library migration,
offline progress and practice, keyboard navigation and automated accessibility at phone, tablet and desktop sizes.
Use `npm test` for the engine and portal tests and `npm run build` for the static frontend.

## Configure Vercel (once)

- Vercel → project → Storage → Create Database/Store → Blob → **Private** access. Connect the store to the project; enable Preview and Production environments, and use the generated `BLOB_READ_WRITE_TOKEN` (or the connected OIDC store configuration). Do not paste it into code. A public Blob store is not compatible with this build.
- Run `npm run credentials` on your computer. It prints a generated strong login password, its scrypt hash, and a random session secret. Keep the password in a password manager. In Vercel → Settings → Environment Variables add `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, and `SESSION_SECRET` (Preview and Production as appropriate). **Do not** add `ADMIN_PASSWORD` to Vercel; that is the password you enter in the login form. Do not share credentials or commit them. Separate preview/production credentials are recommended. If changing the hash or session secret, existing sessions become invalid.
- The admin Content Security Policy pins the bundled MathJax stylesheet hashes in `vercel.json`. Update the hashes and run the browser CSP check when upgrading MathJax.
- Use framework preset Other in `vercel.json`. Install `npm install`; Build `npm run build`; Output Directory `dist`; Root directory repo root; Node 22.x. Remove any old overrides in Settings that conflict with these values. The build copies only public frontend assets; functions are in root `api/` and backend code in `lib/`. Keep frontend output directory `dist`, not `.`.
- Configure **Firewall → Configure → New Rule**: request path equals `/api/login`, rate limit by IP, fixed window 60 seconds, maximum 5 requests, action 429. Review and publish the rule. The in-code limiter is only a warm-instance secondary throttle; configure the Vercel rule before public use. Review Vercel usage limits and plan eligibility (Hobby is non-commercial). See https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting.
- Redeploy the preview after saving environment variables and settings. `VERCEL_ENV=production` writes to `production/`; other Vercel deployments use `preview/` in the private store. Preview content is deliberately separate from production (even when both environments share the same Blob store). Create/publish production categories and exams separately after release.

## Acceptance checks on Vercel Preview

- `/api/catalogue` returns a JSON object with `revision`, `categories`, and `exams` (initially empty). `/api/admin` when signed out returns 401. No credentials are visible in any frontend file.
- `/admin/index.html`: incorrect password is rejected; correct password signs in. Create category `HP Exams`, then subcategory `Patwari`. Upload `examples/sample-exam.json`; validate and preview all answers. Save as draft. Verify an unauthenticated public browser cannot see or retrieve it. Publish it and check Explore. Try category and test-type filters and search.
- Use the admin AI prompt and default marking controls with a deduction of `0.25` and check for `-0.25` in the output. Import two feeders as drafts and check that both appear in the chosen category.
- Enable Practice for a published exam and check the badge and start button. In Practice, check and revise an answer, save and resume, then submit. Start a Test attempt and check that the configured timer and post-submission review work.
- Start sample exam from public catalogue, answer, refresh, submit, check explanations, and retry. Use My tests and My dashboard to revisit saved exams. Edit published content in admin; the new version downloads with a different local ID, leaving earlier history unchanged. Unpublish and confirm it disappears for new visitors; existing local copies still work.
- Check logout; test private admin endpoints in an incognito session (401). Check that cross-origin POSTs return 403. Test category deletion only when empty. Download the admin catalogue backup and verify it includes exam JSON and the question bank. Test offline attempts after the PWA has installed. Confirm the admin and API are never served from service-worker caches.
- Verify old production V1 exams and attempts remain on the same origin after merging, then force-refresh if an old service worker serves V1. To clear only PWA caches use DevTools Application → Service Workers → Unregister and Cache Storage → remove `personal-exam-shell-*`; Keep LocalStorage and IndexedDB intact.

## Question bank and exam builder

1. In Administration, open **Question bank**. Create a question with the visual form or select questions from an existing exam under **Copy questions from an exam**. The form supports all feeder question types, passages, language locks, translations, option explanations and optional marking overrides.
2. Search or filter by section, topic and difficulty. Select questions and choose **Add selected to exam editor**. This adds copies to the current draft in bank order. When the exam editor is empty, it starts a new exam. Questions without overrides use the destination exam's default marking.
3. Open **Exam builder** to set the title, duration, default language and description, reorder questions, and review the number and percentage of questions in each section. Select a category, preview the answer key, then save the draft or publish. The JSON editor remains available for direct editing and imports.

Changes in the question bank apply to future copies. Drafts and published revisions contain their own copies of each question. The bank uses the existing private Vercel Blob store and admin session and can hold up to 3.5 MB of question data. The catalogue backup export includes the bank.

## Publishing workflow

Create a category (optionally a subcategory) → New exam → paste JSON or choose file → Validate & preview → select category and type → Save draft or Publish. Public catalogue includes only categories containing published exams. Edit JSON changes exam content and creates a revision; status controls publish/unpublish independently. Saving changes to a published exam creates a private working draft under the same exam. The published paper stays available. Duplicate creates a distinct server exam. Admin can rename/reorder/delete empty categories and download individual feeders or export a complete catalogue backup.

- **Examinations** lets you find tests by title, category, description, or badge and filter by category or publication status. Use **Import JSON files as drafts** to validate and import one or more feeders into a category. A successful batch appears under Drafts for review and publishing. Each batch accepts up to 20 feeders and the same 3.5 MB request limit as the editor.
- **Default marking** in the Exam editor accepts a deduction amount such as `0.25` on a mobile keypad. The feeder stores `-0.25`, and `0` means no deduction. Apply the marking to review the updated JSON and answer key. Validate or save applies any pending marking edits. Per-question overrides still take precedence.
- **AI prompt** generates the feeder prompt from within Administration, with the same language, marking, and PDF options as the public tool. Copy it into your AI tool, then import the returned JSON as a draft.

## Admin publishing and card banners

- **Edit JSON** opens the working draft when one exists. **Save draft** saves the next version privately. **Publish exam** compares the current and proposed version and offers the proposed answer key. **Discard working draft** removes the private copy. **Unpublish** removes the public listing and preserves its working draft.
- In **Examinations**, select rows and open **Move selected exams**. Choose the destination and review the number of public listings and working drafts that will move.
- In **Card banner**, choose **Use New label** or enter up to 28 characters. Choose **Save banner** to update the card independently of the exam revision, or save the exam first if it is new. To remove it, clear the label and save the banner. Find it on the admin exam row and in Explore. The icon version fits narrow cards, and the overview shows the full label. Reduced-motion settings give it a static appearance.
- In **Question bank → Maintain bank questions**, select rows to change their section, topic, or difficulty. **Find exact duplicates** previews the first entry kept from each group. The comparison includes answers, translations, explanations, marking, and option order. The bank tools preserve already-copied exam questions.

## Recover an administration backup

Export a catalogue backup from Administration. The v2 file includes exams, working drafts, card banners, categories, and the question bank. **Backup & restore** accepts v2 files from earlier releases that omit the working drafts or question bank.

Choose the file and **Preview recovery**. Categories match by name and parent. Exams and their working drafts are recovered as individual draft exams. An exam matches when its feeder and card settings match in the mapped category. Exact matching exams and bank questions are skipped. To recover only the catalogue, clear **Include question bank**. Confirm recovery after reviewing the counts. If a batch is interrupted, preview the same file again to continue from the saved data.

## Design and limitations

- Visitor exams, attempts and theme are stored in IndexedDB. On first open, v1.3 validates and migrates existing `personal-exam-v1` LocalStorage data on the same origin. The original is available for recovery if migration fails. Timed attempts keep their deadlines and the v1 backup format remains compatible. Browser storage quotas still apply. Preview origins have separate data.
- All Blob data is private. Server APIs expose only published metadata/content; they check publication status before returning JSON. Client-side grading necessarily exposes answer keys to visitors who inspect downloaded JSON. Not for official proctored exams.
- Catalogue and bank edits use private Blob ETag conditional writes. The catalogue tracks working drafts separately from public revisions. Each exam revision is immutable. Removing an exam hides it from the catalogue and public API; its old physical Blob revisions remain for recovery and can consume storage. Manually clean unreferenced revisions in the Vercel Storage dashboard after backing up; do not delete active paths. A conflicting upload may leave an orphaned revision. Previously saved public copies cannot be remotely revoked.
- Admin login uses scrypt, signed eight-hour HttpOnly SameSite=Strict Secure cookies (except localhost), origin and custom-header checks, server-side admin authorization, and a warm-instance throttle. Logout clears the browser cookie; a stolen token remains valid until expiry or credential/secret rotation. Vercel WAF is needed for cross-instance throttling.
- One administrator, no analytics/visitor authentication, no user accounts or AI API. Public content downloads only on demand; no per-question API requests. Catalogue and exam requests are uncached at HTTP level for fresh publication state; they count toward Blob and Function usage. Hobby is intended for personal non-commercial usage and free only within included limits.
- Server request limit 3.5 MB (Vercel's function payload cap is larger). Browser private JSON importer retains its V1 size limit. Quiz feeders support text, equations, and optional embedded figures.
- Admin previews and the examination player render supported LaTeX expressions from escaped question text.

## Useful commands

```
npm start
npm test
npm run build
npm run credentials
npm install
```

Official docs: https://vercel.com/docs/vercel-blob/private-storage ; https://vercel.com/docs/vercel-blob/using-blob-sdk ; https://vercel.com/docs/functions/runtimes/node-js .
