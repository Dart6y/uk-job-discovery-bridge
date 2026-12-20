# UK Job Discovery Bridge

An agent-assisted job-search workbench: bring your CV, confirm your profile, discover vacancies, maintain an evidence-based queue, generate tailored documents and fill applications in your own Chrome session.

**Public alpha v0.2.0.** Designed around a UK search; other users supply their own preferences, evidence, eligibility and history. No original candidate information, CVs, employer captures, credentials or application history are included.

## Pipeline

```mermaid
flowchart LR
    A[Your CV] --> B[Agent extracts facts and asks questions]
    B --> C[Confirmed private profile]
    C --> D[Official ATS discovery]
    D --> E[Deduplicated queue and history checks]
    E --> F[Evidence-based review]
    F --> G[Tailored CV and cover letter]
    G --> H[DOCX, PDF and visual validation]
    H --> I[Chrome form filling and uploads]
    I --> J[Final review and authorised submission]
    J --> K[Confirmed outcome and resumable history]
```

The CLI implements queue management, three discovery adapters, review contracts, document rendering, Chrome inspection/filling and outcome recording. Your hosting AI agent reads the CV, asks questions, evaluates evidence, writes plans and checks the rendered pages. The browser command never clicks Submit. Final submission requires explicit user authorisation and a capable hosting agent or the user.

## Install

Requirements: Node.js 24+, Python 3.10+, and an agent with local file and terminal access. Documents require LibreOffice (or Microsoft Word on Windows) and Poppler `pdftoppm`. Browser assistance requires user-started Chrome/Chromium with a dedicated local debugging profile. External applications are installed separately.

```sh
git clone https://github.com/Dart6y/uk-job-discovery-bridge.git
cd uk-job-discovery-bridge
npm ci
python -m pip install -r requirements-documents.txt
npm run doctor
npm test
npm run demo
npm run privacy
node cli.mjs init --cv "../my-cv.pdf"
```

Use your own CV path. PDF, DOCX, TXT and Markdown inputs are copied and hashed without changing the source. The agent extracts the facts; the CLI does not parse a CV or infer eligibility. If you prefer to provide it later, run `node cli.mjs init`.

Give your agent this instruction:

> Read AGENTS.md and docs/ONBOARDING.md. Set up this workflow using my latest CV. Ask only missing questions about my evidence, preferences, eligibility, previous applications and permissions. Confirm the profile before live work. Use the included commands, preserve private data and checkpoints, and show me the final application before submission.

[Onboarding questions](docs/ONBOARDING.md) cover the facts needed to personalise the engine. [Integration instructions](docs/INTEGRATIONS.md) explain source configuration, review JSON, document plans, rendering and browser setup.

## Commands

Run commands from this repository. Except `init` and `import`, JSON plan paths below are relative to `private/`.

| Command | Purpose |
|---|---|
| `node cli.mjs init --cv PATH` | Copy your CV and create private profile, queue, history, answers and sources |
| `node cli.mjs discover` | Fetch configured Greenhouse, Lever or Ashby public boards within a request budget |
| `node cli.mjs import private/new-jobs.json` | Import cached descriptions and deduplicate against queue/history |
| `node cli.mjs queue` | Count vacancies by status |
| `node cli.mjs review-context ID` | Produce the current review contract and evidence fingerprints |
| `node cli.mjs review reports/reviews.json` | Persist evidence-backed READY, HOLD, LOW or INELIGIBLE decisions |
| `python tools/create-templates.py private` | Create optional neutral DOCX layouts for user approval |
| `node cli.mjs documents reports/document-plan.json` | Tailor approved templates, render PDFs, check pages and checkpoint files |
| `node cli.mjs approve-documents ID --visual-reviewed` | Record actual inspection of every rendered page |
| `node cli.mjs browser-inspect ID` | Inspect the approved form in the user's connected Chrome |
| `node cli.mjs browser-fill reports/browser-plan.json` | Fill confirmed answers and upload validated documents; leave Submit untouched |
| `node cli.mjs record-outcome applications/outcome.json` | Store a confirmed outcome and update queue/history |

New vacancies stay REVIEW. A changed description invalidates an unsubmitted review; protected outcomes remain protected. Unknown eligibility stays unresolved. Existing unchanged validated document packages are reused; conflicting versions require explicit handling. No schedules are started.

## What is automated, and what needs an agent?

Discovery uses three official ATS feeds; it is not a universal web crawler. Reviews enforce evidence references and readiness rules; the agent or human still decides whether the evidence is true and relevant. Document generation replaces exact template paragraphs and renders real PDFs; the agent chooses truthful wording and checks spelling and layout. Browser filling uses explicit labels/selectors and confirmed answers; unsupported forms, authentication and access challenges require user handling.

There are no bundled model API keys, subscription services or automatic model calls. Hosting-agent usage, external tools and their costs depend on your environment. This release has been tested with synthetic data on Windows; see [validation](docs/VALIDATION.md) and [release scope](docs/RELEASE_SCOPE.md).

## Privacy and licence

All candidate data belongs under ignored `private/`. Never publish it, including in a private repository. Publishing uses an explicit file manifest and a privacy check. No applications are submitted during setup or tests.

MIT licensed. Third-party notices and retained licences are in [NOTICE.md](NOTICE.md) and `third_party/`. The original private installation remains separate from this portable public package.
