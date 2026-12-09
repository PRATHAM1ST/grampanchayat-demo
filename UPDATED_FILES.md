# Updated files

Based on `d18477749f263326f3a27bb7b2371fc58e4cf376` from the supplied GitHub repository.

This update contains **22 added or modified files**. No file deletions are required.

The complete-project ZIP includes the rest of the existing source and assets. The changed-files ZIP contains exactly the files below at their repository-relative paths.

| Change | Path | Purpose |
|---|---|---|
| Modified | `.gitignore` | Exclude optional installed test dependencies and coverage output. |
| Modified | `README.md` | Updated run, upgrade, testing and messaging guidance. |
| Added | `UPDATED_FILES.md` | This list of files changed from the source revision. |
| Added | `UPDATE_NOTES.md` | Implementation summary, audit mapping and operational dependencies. |
| Added | `VERIFICATION.md` | Test commands, recorded results and practical limits. |
| Modified | `api/index.py` | Expose accurate messaging mode in hosted demo responses. |
| Modified | `app.js` | Resident and staff UI, contact flow, validation, state preservation and status fixes. |
| Modified | `gu.js` | Localize interface text without translating resident/staff records. |
| Modified | `hosted_demo.py` | Coherent sample timelines and compatible additive API fields. |
| Modified | `index.html` | Page landmarks, visible service banner and new script load order. |
| Added | `package-lock.json` | Reproducible development dependency versions. |
| Added | `package.json` | Optional development test scripts and jsdom dependency; no runtime build. |
| Modified | `server.py` | Optional intake note, configurable response expectation, mode metadata and related links. |
| Modified | `style.css` | Updated responsive site styling, contrast, focus and control treatments. |
| Added | `test_app.cjs` | Actual-script DOM integration tests with mocked APIs. |
| Modified | `test_hosted_demo.py` | Hosted persistence, older settings and sample chronology regressions. |
| Added | `test_http.py` | Static handler and hosted mode routing regressions. |
| Added | `test_ui.js` | Dependency-free state, normalization and ticket-rendering unit tests. |
| Modified | `test_workflow.py` | Backend lifecycle, role, note, settings and related-record regressions. |
| Added | `ui-copy.js` | Additional Gujarati and Hindi interface copy. |
| Added | `ui-state.js` | Phone normalization and reusable form/view state preservation. |
| Modified | `workspace.js` | Localized ticket dates, terminal outcomes and protected original-language content. |

## Applying to an existing checkout

Preserve any local edits first. Extract the changed-files archive into the existing project folder, keeping these paths. Keep the existing database and environment configuration. Run the commands in VERIFICATION.md, then review the changes before committing or deploying.

The archives contain no Git history, environment files, databases, credentials, installed dependencies or generated test data.
