# Release validation

Validation date: 20 December 2026. All candidate/job data used here was synthetic; no applications were submitted.

Local Windows checks:

- Node regression suite covers import idempotence, known application blockers, protected outcomes, URL/path constraints, review evidence requirements, stale reviews, ATS-shaped fixtures, robots/request budgets and outcome-checkpoint recovery.
- A real isolated headless Edge/CDP test fills a synthetic form and attaches a fixture. It verifies Submit remains untouched and the owning browser session stays connected. This is a browser integration test, not a live employer application.
- Three Python unit tests check exact-paragraph DOCX editing, unchanged template bytes, protected text and path confinement.
- A fresh synthetic candidate profile completes intake, READY review, neutral template creation, real Word rendering and Poppler previews. It produces two DOCX files, two text-extractable one-page PDFs and two PNGs. The release agent inspected both pages for visible clipping and layout problems.
- Publication is restricted to the explicit release manifest, with sensitive-content checks. The original runtime and candidate folders are excluded.

The GitHub Actions workflow additionally configures Linux tests with Chromium, LibreOffice and Poppler. Its status is reported by GitHub; configuration alone is not evidence of a successful run. The isolated local test does not establish compatibility with every clean machine, renderer, provider feed or employer form. Live provider discovery was deliberately not performed during publication.

Reproduce: `npm ci`, install documented Python/rendering dependencies, `npm test`, `python -m unittest discover -s test -p '*_test.py'`, `npm run demo`, `npm run privacy`, then `node tools/smoke-test.mjs`. For the browser integration test, install Chromium with `npx playwright-core install chromium` or set `BRIDGE_TEST_BROWSER` to an installed compatible browser. Without one, that test is explicitly skipped. The smoke test leaves its synthetic temporary folder for visual inspection; inspect all rendered page images rather than assuming an automatic layout pass.
