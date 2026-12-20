# Attribution and third-party components

UK Job Discovery Bridge began as a private integration of job-search tools and has been separated into this configurable workbench. `source-provenance.json` records the five unchanged reusable modules extracted from that workspace. The portable runtime and onboarding files are provided under the root MIT licence.

- [CareerOps](https://github.com/santifer/career-ops), by Santiago Fernández de Valderrama: optional upstream integration in the original installation, MIT licensed. Its original notice is retained under `third_party/career-ops-LICENSE.txt`. It is not a required installation for this release.
- [AI Job Search](https://github.com/MadsLorentzen/ai-job-search), by Mads Lorentzen: optional upstream integration in the original installation, MIT licensed. Its original notice is retained under `third_party/ai-job-search-LICENSE.txt`. It is not a required installation for this release.
- Playwright Core: browser connectivity library, Apache-2.0. Its licence and notice are retained under `third_party/`. npm installs the dependency; its source and browser binaries are not vendored here.
- lxml and pypdf: separately installed Python dependencies. Their own licences apply. They are not vendored into this repository.
- Microsoft Word, LibreOffice, Poppler and Chrome/Chromium/Edge: separately installed optional tools, governed by their respective licences. No binaries are distributed by this project.

The project does not claim authorship of those tools, of employer ATS services, or of the hosting AI agent. Public API adapters follow provider documentation linked in `docs/INTEGRATIONS.md`. Original private candidate data and documents are not part of the release.
