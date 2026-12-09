# Gram Setu — UI and flow update

**Prepared:** 9 December 2026  
**Source:** https://github.com/PRATHAM1ST/grampanchayat-demo  
**Base revision:** `d18477749f263326f3a27bb7b2371fc58e4cf376`

This package updates the supplied application. It retains the existing resident/staff workflows, three supported interface languages, Python API, SQLite/libSQL storage, Vercel entry point, local audio assets, and official UX4G component stylesheet.

## Use the package

The complete-project ZIP contains a `grampanchayat-demo/` folder. Extract it, open a terminal in that folder, and run:

```sh
python server.py
```

Open **http://127.0.0.1:8765**. No JavaScript build or npm installation is needed to run the application. The existing local-run requirement is Python 3.11 or later; the Vercel Python configuration targets Python 3.12.

The changed-files ZIP contains only added or modified files at their repository-relative paths, plus these notes and the file manifest. Extract it into your existing project folder after preserving any local edits. No files need to be deleted for this update. Do not replace your database or environment configuration.

Neither archive includes `.git`, databases, credentials, `.env` files, installed Node packages, or test-generated records. No remote commit, push, or deployment was performed.

## What changed

### A clearer resident entry point

- The home page has a shorter introduction, one primary **Request a call** action, a secondary **Check my request** action, and earlier visibility of the four supported issue categories.
- The village image, purple identity and local-script fonts remain. The site layer uses calmer surfaces, clearer spacing and consistent cards instead of changing the application framework.
- Navigation and accessibility controls have visible labels. The language selector names each language in its own script. Text-size controls show the current percentage; contrast is explicitly labelled On/Off.
- Demo mode is visible near the top of every route, with an explanation of fictional records and storage in Help.

### Safer, more understandable callback entry

- Changing interface language preserves the phone number, chosen call language, ownership, safe-contact choice, time preference, locality, notification preference, optional note and open disclosures.
- Resident drafts stay in the current page's memory. They can survive navigation within that loaded page, but are not promised to survive closing or reloading the tab. Successful submission clears the intake draft.
- A persistent phone-format hint explains the 10-digit Indian mobile format, optional `+91`, and supported Gujarati/Hindi numerals. Invalid mobile numbers receive a localized message associated with the field.
- Contact safety is grouped separately from timing/location and message updates. Message options are disabled until permission to mention the issue is granted; unconfigured live messaging is explained.
- An optional note, limited to 1,000 characters in both the interface and API, reaches the staff callback detail. The copy states that it does not itself create an issue ticket or replace the callback workflow.
- Submit controls expose a busy state, prevent a duplicate click while a submission is pending, and restore their label after a failed request.
- Confirmation separates a received call request from a recorded issue ticket and provides a copy-reference action.

### More honest help and status information

- Help displays office location, opening hours and phone when configured, including a callable phone link. Missing values are described as unpublished; no real contact details or service promise was invented.
- Administrators/supervisors can publish a callback response expectation through the existing settings screen. Existing saved settings remain compatible.
- Configured SMS/WhatsApp contact links open the resident's messaging app. When no text route exists, the interface says so and describes an assisted callback option without representing it as an equivalent text-only service.
- Demo-only messaging is distinguished from configured messaging in named-account installations. Provider configuration does not claim successful delivery.
- Closed, out-of-scope and duplicate tickets no longer promise a future update. Reported work completion remains a separate state so resident feedback is still possible.

### Better staff context

- Callback rows show when the request was made, the preferred time and any scheduled retry. Retry inputs and display use India time consistently.
- Related request/ticket links include a title and status where the authorized API response supplies them.
- Initial resident notes appear on callback detail, while original wording is escaped and protected from interface translation.
- Ticket dates are easier to read. Clear Gujarati, Devanagari and Latin-script records receive language markup using a conservative script heuristic; mixed text is left unclassified.
- Timeline notes no longer repeat an identical status heading. Fresh hosted samples have distinct ages, increasing history timestamps and coherent completion/closure dates.
- Successful staff submissions clear the saved form draft before the next view restores it. Failed submissions retain the draft.

## Audit coverage

| Finding | Implementation in this package | Remaining dependency |
|---|---|---|
| F01 — invisible primary Help action | Explicit white primary-button foregrounds in normal and high contrast styles, for links and buttons | Verify computed colors and all states in a real browser |
| F02 — language switch loses entries | Shared view-state capture/restoration, including disclosures and OTP-slot resynchronization | Real-device and assistive-technology checks |
| F03 — no actionable office contact | Configurable contact cards, telephone link and honest empty states | Office must supply verified location, hours and phone |
| F04 — unclear callback/data expectations | Configurable response expectation, data-use guidance, distinct demo instructions and confirmation | Office must define its real response and retention policies |
| F05 — missing passage-language markup | Protected original-language record markup | Heuristic is not a general language detector; review mixed-language content |
| F06 — closed case promises future update | Terminal states suppress deadlines and show outcome guidance | Old stored dates are preserved as data; the UI does not present them as pending promises |
| F07 — demo framing too quiet | Persistent mode-aware banner and Help explanation | Verify deployed configuration |
| F08 — inconsistent resident labels | Request a call / Check my request / Help vocabulary | Local-language editorial review with residents |
| F09 — mixed contact preferences | Safety, timing/location and notification groupings with explanatory text | Validate real office contact practices |
| F10 — phone correction guidance | Format hint, numeral normalization and localized field-associated errors | Real-browser native-validation checks |
| F11 — limited queue/link context | Relative request age, callback timing and descriptive related links | Confirm staff triage priorities in a pilot |
| F12 — repetitive sample timelines | Duplicate-note suppression and more coherent new seed histories | Existing browser workspaces are not silently reset |
| F13 — dominant hero/action hierarchy | Compact hero, one primary task, earlier service cards and clearer spacing | Browser/device visual review |
| F14 — cryptic accessibility controls | Visible text-size, contrast and read-aloud labels; focus and forced-colors styles | Keyboard/screen-reader testing; audio remains an instruction aid |
| F15 — unclear nonvoice alternative | Visible configured text channels, honest unavailable state, assisted-use guidance and optional initial note | A complete text-only intake/response service still requires operational support and configuration |

## Configuration before a real service

Sign in to the staff workspace using the appropriate authorized role and open **Ownership and help desk**. Supply verified office location, hours, official number and an agreed callback response expectation. Empty fields remain visibly unpublished.

For live messaging, follow the existing named-account/provider setup in README.md. The demo OTP is a simulated code shown on screen; the named-account resident flow retains private access codes. No new live OTP service is introduced by this update.

The hosted browser demo stores workspace data in the browser and submits it to the demo API for processing. Clearing site data resets that workspace. The local installation uses its existing database. The update preserves existing saved workspaces; fresh seed chronology appears in a newly created/reset hosted demo.

The optional note improves preparation for a callback. It is not a complete nonvoice accessibility solution. An office must enable and staff a real text contact route before relying on it for residents who cannot use voice calls.

## Verification and practical limits

The package includes backend workflow/routing tests, dependency-free frontend helper tests, and full-script DOM integration tests with mocked API responses. See **VERIFICATION.md** for exact commands and recorded results.

The separate cloud browser could not connect to the local loopback preview server. Therefore this update has not received a fresh rendered-browser, mobile-device, browser-zoom, screen-reader, live SMS/WhatsApp, or production-deployment verification. DOM simulation does not measure layout, paint, contrast after browser styling, or actual speech playback. The code and automated results are provided without a claim of full WCAG or GIGW conformance.

For a final acceptance pass, check the home, callback, receipt, Help, tracking and staff screens at a narrow phone width and desktop width; use keyboard-only navigation; switch languages with a populated form; test browser zoom; verify primary actions in both contrast modes; and confirm actual office contact details. Use an isolated demo with sample data for those checks.
