# Onboarding a new user

The agent should ask these questions in a conversation, not dump the entire list at once. Extract what the CV already answers and ask only what remains unclear. Record user confirmations and preserve unresolved facts.

## CV and evidence

1. Which CV is the latest version? May the agent copy it into the local private workspace?
2. Are any dates, titles, certifications or achievements outdated? Which projects were individual versus team work, and what did the user personally do?
3. Are there recent projects, portfolio links or experience missing from the CV? Request supporting facts before using them.

## Job preferences

4. Which roles and seniority levels are the main priority? Which are backups or unwanted?
5. Which countries and cities are acceptable? What are the preferences for onsite, hybrid, remote work and relocation?
6. What are the minimum salary, currency, availability, contract preferences and acceptable shift/travel requirements?

## Relevant eligibility facts

7. What current work permission can the user confirm for the target country? Is it time-limited, and is sponsorship needed now or later? These are declarations, not an independent legal verification.
8. Where relevant to the chosen jobs, what driving, residency, qualification or already-held-clearance facts can be confirmed? Keep unknowns unresolved; do not collect identity-document numbers.

## History, documents and access

9. Which roles were already applied to, rejected, withdrawn or declined? Are there companies or application channels to avoid? Is the history complete or partial?
10. Which CV/letter templates and output formats should be used? What wording, layout and page-count rules are protected?
11. Is a Chrome/browser connection available? Is the user signed in where needed? Let the user handle credentials, authentication codes and access challenges directly.

## Authorisation

12. May the agent search live sources, and within what budget? May it generate documents and fill approved forms? Should applications be submitted only after individual approval, or is a specific batch authorised?
13. Is recurring discovery wanted? If so, agree the scope and schedule separately; installation itself enables nothing.

## Confirm and save

Summarise confirmed facts, priorities, evidence gaps, history coverage, tools and permissions. Ask the user to correct the summary. Save the resulting profile in `private/profile.json`, previous applications in `private/history.json`, and unresolved questions in the profile. Never substitute the original project owner's facts.

An evidence entry should be specific:

```json
{
  "id": "project-test-001",
  "claim": "Compared expected and observed results in a project test set",
  "source": "user-provided CV or confirmed project notes",
  "quote": "Exact supporting wording from that source",
  "level": "ACADEMIC_PROJECT",
  "ownership": "TEAM_CONTRIBUTION_CONFIRMED",
  "limitations": ["Not professional QA employment"]
}
```

Do not use a candidate declaration as independently verified employer eligibility. Do not change unknown booleans to false: unknown sponsorship or licence information is different from a confirmed no.
