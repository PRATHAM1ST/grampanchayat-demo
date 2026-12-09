# Verification record

**Date:** 9 December 2026  
**Runtime used:** Python 3.12.16 and Node.js 24.22.3  
**Source base:** `d18477749f263326f3a27bb7b2371fc58e4cf376`

## Automated results

**55 tests passed: 16 backend/routing tests, 22 frontend helper tests and 17 actual-script DOM integration tests.**

| Area | Command | Result |
|---|---|---|
| Existing and extended backend workflows, hosted persistence and handler routing | `python -m unittest -v test_workflow test_hosted_demo test_http` | 16 passed |
| Frontend view-state, phone normalization and ticket rendering helpers | `node --test test_ui.js` | 22 passed |
| Actual HTML/script execution with DOM forms/events and mocked API responses | `node --test test_app.cjs` | 17 passed |
| Combined frontend suite | `npm test` | 39 passed |
| JavaScript syntax | `node --check` on the five runtime scripts and two test scripts | Passed |
| Site CSS syntax | Parsed `style.css` with the installed `rrweb-cssom` development dependency | Passed; this does not validate browser rendering |
| Patch formatting | `git diff --check` | Passed |

The optional development dependencies were installed from the committed lockfile using `npm ci --ignore-scripts`. They are not needed to run the app and are not included in the ZIPs as installed packages.

## Reproduce

From the extracted project folder:

```sh
python -m unittest -v test_workflow test_hosted_demo test_http
node --test test_ui.js
npm ci --ignore-scripts
npm test
```

The Python tests create temporary databases. The DOM tests mock all API responses and do not send network requests, callbacks, SMS or WhatsApp messages.

## What the tests cover

- Existing lifecycle, role restrictions, private access codes, resident feedback, referral/transfer history, incoming-message replay and opt-out behavior.
- Optional note validation, persistence and staff visibility; optional public response expectations; backward compatibility for older settings.
- Mode reporting without credentials, including verification that configured credentials do not turn new demo messages into live queued messages.
- Hosted sample chronology, terminal due dates, serialization, OTP behavior and resident data isolation.
- New JavaScript asset routing and continued rejection of backend/database paths by the local static handler.
- Original-language text escaping and markup, localized dates, terminal-state rendering, ticket filters and sorting.
- All callback values and disclosures through language changes, original note wording, checkboxes, dependent selects and file-restoration fallback.
- Actual English, Gujarati and Hindi resident page rendering; invalid phone correction; normalized valid submission and receipt; editable values after an API error.
- Demo and named-account copy; configured contact links and response expectations; terminal tracking versus active due dates.
- Retained private code and OTP values, including resynchronized visible OTP slots.
- A delayed route response not replacing a newer page.
- Staff attempt and update drafts surviving API failure, then clearing before a successful rerender can restore stale values.

The staff DOM fixture supplies the browser-style named form-control lookups `form.kind` and `form.status`, which jsdom does not implement. Production handlers and form events still execute in the tests.

## Not established by these checks

The local preview started, but loopback HTTP/browser connections could not be completed in this execution environment. No successful end-to-end browser session of the modified app is claimed.

The tests do not establish responsive paint/layout, computed contrast in a real browser, keyboard focus visibility, native validation presentation, 200%/400% browser zoom, forced-colors rendering, screen-reader announcements, actual audio playback, live provider delivery, production hosting, or a complete nonvoice service. These remain acceptance checks for the deployment environment.

This is a tested code update with accessibility improvements, not a WCAG/GIGW conformance certificate. See UPDATE_NOTES.md for the audit-to-implementation mapping and remaining office configuration.
