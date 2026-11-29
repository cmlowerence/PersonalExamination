# Personal Exam — v1.0

A private, static, JSON-driven examination player. No accounts, database server, paid AI API, npm packages or build step. The app is built with modular HTML, CSS and JavaScript, using a bundled MathJax SVG renderer for LaTeX. This edition is intentionally not React: no package installation is necessary. All application source is included.

## Run locally on Windows

1. Extract the ZIP. Open the `PersonalExam` folder in VS Code.
2. If Node.js is not already installed, install an LTS version (18 or newer) from https://nodejs.org/ .
3. Open a terminal in this folder. Run `npm start` (or `node server.mjs`).
4. Open **http://localhost:4173/** in Chrome or Edge. Keep the server terminal open. Alternatively double-click `START-WINDOWS.bat`.
5. On the dashboard click **Load sample exam**, then **Validate JSON**, **Import examination**, and **Start new attempt**.

Do not open index.html directly from File Explorer: ES modules, fetch, and service workers need an HTTP(S) origin. Do not switch between `localhost` and `127.0.0.1` because browser storage is origin-specific. No `npm install` or build is required. The local Node server only serves static files and binds to loopback; it is not a hosted backend.

## Publish for phone and PC (GitHub Pages)

Create a public repository such as `personal-exam`. From the extracted PersonalExam folder:

```bash
git init
git add .
git commit -m "Initial Personal Exam v1"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/personal-exam.git
git push -u origin main
```

Use repository Settings → Pages → Deploy from a branch → main → /(root) → Save. The resulting URL is normally `https://YOUR-USERNAME.github.io/personal-exam/`. This is a static site; no exam data is sent to GitHub unless you intentionally commit it. Do not commit your private exam backups. Open the site once on each device, then use the browser's install/Add to Home screen feature if available. Offline mode depends on successful initial service worker caching and browser support. When updating shell assets, bump the cache version in `sw.js`.

## Typical workflow

1. Go to AI prompt. Enter exam title, question count, duration, marking scheme, syllabus/difficulty instructions. Generate and copy the prompt into ChatGPT or your preferred AI.
2. Paste the returned JSON into Import (or upload the JSON file). Validate and import. Duplicate IDs are rejected; a revised exam needs a new ID to preserve old attempts.
3. Start the exam. Responses and review flags save immediately. Save & exit preserves the attempt; time continues running. Resume from the exam library. Submission is final for that attempt. Expired attempts are submitted when the app is open or next reopened.
4. Review the score, section breakdown and answer key. The correct answer and your selection are clearly marked, with explanations, optional alternatives, additional facts and sources. Filter questions by outcome or review status. Reattempt the complete exam or retry incorrect/skipped questions. Retry sessions keep the original exam duration and marking but have their own maximum marks and history.
5. Settings → Export full backup regularly; restore replaces the local library after confirmation. A result can also be exported on its own.

## Feeder contract

See `exam.schema.json` and `examples/sample-exam.json`. `src/engine.js` is the authoritative runtime validator, adding cross-field checks that JSON Schema alone cannot enforce (e.g. unique IDs and answer references). Required exam fields: schemaVersion (`"1.0"`), id, title, durationMinutes (positive or null), marking (`correct` > 0; `incorrect` and `unattempted` ≤ 0), questions. Question fields: id, section, type, question, explanation. Choice types require options with IDs and text plus correctAnswers with IDs. Supported types are single_select, multi_select (exact match, no partial credit), true_false (IDs true/false), assertion_reason (one correct choice), numeric and integer (correctValue, optional absolute tolerance; integer exact only). Use passage for comprehension text. Optional topic, difficulty, marking override, optionExplanations, additionalInfo and references. Shuffle flags are optional and order is persisted per attempt. Use plain Unicode text, `$...$` or `$$...$$` for math; escape backslashes in JSON strings. Text is escaped instead of rendered as arbitrary HTML. English and Hindi Unicode are supported. References are shown as provided, not independently verified.

Import accepts a complete JSON object (optionally fenced), up to 1,000 questions, within browser storage capacity. No multi-part automatic merging, diagram/image fields, sectional attempt limits, matching or partial-credit scoring in v1. The source schema is suitable for generating future compatible feeders; ask the AI to create a JSON file for long exams.

## Tests and limitations

Run `npm test`. It uses Node's built-in test runner. 17 automated tests cover parsing, validation, scoring, numerical tolerance, exact multi-select, marking overrides, shuffling, deadline, backup integrity, retries, negative scores and 200-question grading. JavaScript syntax checks and HTTP asset checks were also performed. Full UI and service worker browser tests could not be run in the creation environment because the managed Chromium browser blocks local navigation; verify the manual checklist below before relying on a real mock exam. No claim of zero bugs is made.

Manual acceptance checklist:

- [ ] Import sample, validate it, reject a duplicate and reject an invalid answer ID.
- [ ] Start sample, select B on Q1, enter 3 on Q2, select A and C on Q3, select False on Q4 and leave Q5 blank. Mark Q1 for review. Refresh on Q2; answer, position and deadline must persist. Submit; expected score **2.75/5**, three correct, one wrong, one skipped, accuracy 75%.
- [ ] Review correct answers and alternative explanations; filter incorrect and skipped. Retry mistakes (2 questions); previous attempt remains. Reattempt full exam and verify independent history.
- [ ] Import an exam with durationMinutes 0.05 and new ID, start it, wait for expiry; results should open automatically. Repeat, close app before deadline and reopen afterward; expired attempt should appear in history.
- [ ] Export backup, restore after confirmation and verify saved history. Try invalid backup; it must be rejected.
- [ ] Open app on mobile and test touch selection, palette and results. Check math in Q2, dark theme and Hindi in Q5.
- [ ] After successful service worker installation, disconnect internet and reload the hosted site; library and saved exams should still open.

## Local storage

The app uses localStorage rather than a database service to keep v1 small. Browser quotas vary (often about 5 MiB for localStorage per origin); avoid large collections and export backups. If saving fails, the app reports the error rather than claiming data was saved. Browser data deletion, private browsing, browser profile changes or moving the site to a different origin may remove access to saved exams. Devices don't automatically sync. A timed exam uses an absolute deadline; the local clock is not tamper-proof. Answer keys are present in the JSON and can be viewed using developer tools: this is not a secure proctored assessment system. Structural validation cannot verify factual answer accuracy.

MathJax is bundled under its Apache-2.0 license (see vendor/MATHJAX-LICENSE.txt). No other external runtime packages are needed.
