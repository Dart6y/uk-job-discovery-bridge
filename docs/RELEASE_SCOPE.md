# Release scope: v0.2.0

This standalone public alpha packages an executable agent workbench, not the original private runtime or database.

Included: CV copy/hash and private onboarding; conservative import and history deduplication; bounded public Greenhouse, Lever and Ashby discovery; profile/job-bound review decisions; exact-paragraph DOCX tailoring; real PDF rendering with page/text checks and PNG previews; manual visual approval; local CDP Chrome inspection, confirmed-field filling and validated uploads; confirmed outcome tracking; synthetic regression tests.

An AI agent or human supplies CV extraction, evidence assessment, target selection, tailored wording, plans and actual visual inspection. Browser automation does not click Submit. The user or a hosting agent with explicit submission authorisation performs that final step and records the real outcome.

Not included: the original candidate profile, history, CV templates or bullet bank; private vacancy captures; original recurring schedulers/model runners; universal ATS support; a Chrome extension; CAPTCHA/login bypass; an unattended application service. No live employer application has been used to validate this release. Provider adapters are tested against synthetic API-shaped fixtures, not a claim of exhaustive live coverage.

Other users can initialise an independent profile. The code does not establish immigration eligibility or sponsorship availability; unknowns must stay unresolved. Paths and employer configurations are supplied by each user. Runtime privacy is a local responsibility: ignored files are not encryption or an access-control system.

Five core modules are reused from the original workspace. `source-provenance.json` records their source-relative paths and hashes. The portable CLI/runtime and supporting tests implement the public integration boundary. MIT and third-party notices accompany the release. External binaries are not distributed.
