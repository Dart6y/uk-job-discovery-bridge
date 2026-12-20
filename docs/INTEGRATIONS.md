# Integration contracts and limits

## Discovery

Configure `private/sources.json` with supported official board tokens:

```json
{
  "max_requests": 10,
  "sources": [
    {"provider": "greenhouse", "board": "REPLACE_WITH_BOARD_TOKEN", "company": "REPLACE_WITH_COMPANY"},
    {"provider": "lever", "board": "REPLACE_WITH_BOARD_TOKEN", "company": "REPLACE_WITH_COMPANY", "region": "eu"},
    {"provider": "ashby", "board": "REPLACE_WITH_BOARD_TOKEN", "company": "REPLACE_WITH_COMPANY"}
  ]
}
```

Remove unused examples rather than searching placeholder boards. No sources are configured by default. Discovery requires a confirmed profile and `permissions.live_discovery: true`.

Provider contracts:

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html): public jobs endpoint with `content=true`.
- [Lever Postings API](https://github.com/lever/postings-api): public JSON postings, with global/EU host selection.
- [Ashby public Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api): listed public jobs and their descriptions.

Requests are GET-only, bounded to 2–40 per run, with 10-second timeouts, a 4 MB response cap and sequential pacing. Robots checks count against the request budget; denials, unavailable policies and redirects require review. No CV, profile or application answers are sent to these discovery APIs.

The original private installation supported additional providers. Only the three adapters above are packaged and fixture-tested here. Provider-specific pagination and very large boards are limitations; this release does not claim exhaustive coverage. Location and eligibility must still be verified before READY. The public CLI does not enable recurring schedules.

## Review format

Run `node cli.mjs review-context VACANCY_ID` and edit the generated private template. Each requirement must quote the saved description verbatim and cite confirmed profile evidence IDs when marked MET. READY requires a current vacancy/profile fingerprint, complete description, resolved eligibility, confirmed history coverage and no open questions or required gaps. This validates the review contract; it is not independent verification of credentials or legal entitlement.

Apply the review using `node cli.mjs review reports/reviews.json`, where the file is an array. A different description resets an unsubmitted vacancy to REVIEW; submitted and other protected outcomes are preserved. There is no model API dependency: the hosting agent or a human prepares the review.

## Documents

Requirements: Python 3.10+, `pip install -r requirements-documents.txt`, and either LibreOffice or Windows Microsoft Word. Poppler's `pdftoppm` creates the mandatory page images. Point to custom installations using `BRIDGE_PYTHON`, `BRIDGE_SOFFICE` and `BRIDGE_PDFTOPPM`.

Use your own approved DOCX CV and letter templates under `private/`, or run `python tools/create-templates.py private` to create neutral layouts and then approve their design. A PDF CV can be imported as evidence; it is not automatically converted into an editable Word template.

Create a private document plan using the shape in `examples/document-plan.example.json`. Every replacement must match exactly one complete template paragraph and cite confirmed evidence. The generator changes only `word/document.xml`, preserves protected text and refuses active external Word content. It saves DOCX, renders actual PDF output, checks page count/text extraction, and produces page PNGs. An overflowing CV fails rather than silently shrinking fonts.

The agent must inspect every generated page and check spelling, unsupported claims and layout. Only then run `node cli.mjs approve-documents VACANCY_ID --visual-reviewed`. A validated package is preserved; changed evidence or a different plan requires an explicitly versioned package rather than overwriting it.

## Chrome application assistance

Install npm dependencies and start a dedicated local Chrome/Chromium/Edge debugging profile yourself. Follow the browser's current instructions for remote debugging and sign in directly. Do not expose the debugging port to other machines or reuse a personal default browser profile. No browser executable is bundled or launched automatically by the CLI.

Set `BRIDGE_CDP_URL` to your explicit local endpoint, for example `http://127.0.0.1:9222`. [Playwright's CDP documentation](https://playwright.dev/docs/api/class-browsertype#browser-type-connect-over-cdp) describes the connection. The CLI accepts only a loopback HTTP endpoint, verifies the current READY review and matches the visible company/role before interacting.

Inspect a form using `node cli.mjs browser-inspect VACANCY_ID`. Prepare the plan shown in `examples/browser-plan.example.json` and run `node cli.mjs browser-fill reports/browser-plan.json`. Field labels must match; values come from confirmed profile fields or confirmed question-specific answers with evidence IDs. Unknown values, passwords and sensitive identity-number fields are left for the user. Uploads must belong to the current visually validated document package.

The command fills and uploads, takes a private screenshot and reports FILLED_NOT_SUBMITTED. **It never clicks Submit.** Final submission requires user approval and either the user or their authorised browser agent. Login challenges, CAPTCHAs, unusual widgets and unsupported forms require intervention. This is not a universal unattended application bot.

Record only an actual confirmed outcome using `node cli.mjs record-outcome applications/outcome.json` with `{ "id": "VACANCY_ID", "status": "SUBMITTED", "confirmed": true, "evidence": "Describe the actual confirmation or user confirmation" }`. A draft or filled form is not confirmation.
