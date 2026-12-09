# ગ્રામ સેતુ · Gram Setu

ગુજરાતના ગ્રામજનો માટે ફોન આધારિત પંચાયત સહાય કેન્દ્રનો સ્થાનિક પ્રોટોટાઇપ. રહેવાસી ફોનની વિનંતી કરે છે, સહાયક સમસ્યા સાંભળીને ટિકિટ બનાવે છે, અને કામ થયા પછી રહેવાસી પરિણામની પુષ્ટિ કરે છે. નવાપુરા આ ડેમો માટેનું કાલ્પનિક ગામ છે.

## UI and UX update — 9 December 2026

This version implements the UI and flow improvements reviewed for the existing Gram Setu demo. It keeps the vanilla JavaScript frontend, Python backend, official UX4G assets, three interface languages, and existing staff roles. No frontend build step is needed to run the app.

Start with [UPDATE_NOTES.md](UPDATE_NOTES.md) for the change summary, audit coverage, configuration steps, and verification limits. [UPDATED_FILES.md](UPDATED_FILES.md) lists the files changed from the supplied repository revision. The optional Node dependencies are for tests only.

## Run locally

Use Python 3.11 or later. No package installation is needed.

```powershell
python server.py
```

Open [Gram Setu](http://127.0.0.1:8765). The site opens in Gujarati. The language menu also offers English and Hindi. Gujarati and Hindi use pre-generated narrated clips for the main resident screens and common tracking states. Playback uses local MP3 assets. English uses browser speech. Case notes and private codes are not sent to the voice provider. Free-text notes stay in the language in which they were entered.

## Try the workflow

1. Request a callback using a fictional mobile number. Use that same number on the resident tracking screen.
2. Open **કર્મચારી કાર્યસ્થળ** in the footer. Choose **ફોન સહાયક**. Record a connected call, read the issue summary back, create a ticket for each issue, then finish the callback.
3. Enter as the assigned official. Review the ticket, record progress, provide a next-update date, and report completion. Staff can attach a photo or keep a note internal.
4. Enter the six-digit code displayed in the simulated SMS, then open any callback or ticket on the resident dashboard. Confirm the outcome, dispute it, or request another call.
5. Use the supervisor workspace to review disputes, reassign cases, configure ownership, or close a confirmed case.

The local demo offers role selection. To use named staff accounts, stop the server, run `python server.py --setup-admin`, then restart. Sign in as the admin to create individual staff accounts and configure each category's owners. Use a fresh database for a new pilot. Set `GRAM_DB` to select its path.

## Interface references

Resident and staff routes load the official ux4g-web-components 3.4.0 stylesheet and its assets from this repository. Shared templates use its buttons, input fields, native selects, checkboxes, cards, status tags, alerts, and timelines. Staff queues use its tab styling and responsive table. Native HTML handles disclosure, validation, and keyboard interaction. The village masthead, ticket document layout, and translations are specific to Gram Setu. The responsive layouts, visual hierarchy, and regional typography are informed by the DBIM toolkit and GIGW guidance. This update is not a GIGW or WCAG conformance certification. The village photograph is generated for the fictional Navapura demo. A live rollout requires formal review of the full GIGW checklist and approved Panchayat identity.

- [UX4G components](https://www.ux4g.gov.in/components)
- [Official UX4G web component package and installation](https://github.com/ux4g-negd/web_design_system)
- [DBIM mobile app guidance](https://dbimtoolkit.digifootprint.gov.in/dbim-applications?type=mobile_apps&slug=user-interface-and-user-experience-ui--ux-design)
- [GIGW 3.0 guidelines](https://guidelines.india.gov.in/guidelines/)

## Verification

Backend and hosted-routing regression tests use temporary databases:

```sh
python -m unittest -v test_workflow test_hosted_demo test_http
```

Dependency-free frontend helper tests need Node 20 or later:

```sh
node --test test_ui.js
```

To also run the full app in a simulated DOM with mocked API responses:

```sh
npm ci --ignore-scripts
npm test
```

These tests exercise form state, rendering and API contracts. DOM simulation does not measure responsive layout or replace keyboard and screen-reader testing in a real browser.

The tests create temporary databases. Local application records persist in `panchayat.sqlite3`. The service binds to loopback. Calls are made manually. Demo mode records simulated messages. Named-account installations can send messages through a configured provider; configuration is not proof of delivery. The app does not dial residents automatically or connect to government systems. A live rollout requires the Panchayat's approved desk details, operators, service commitments, hosting with HTTPS, backups and retention settings.


## WhatsApp and SMS

In the demo staff queue, use **Test incoming message** to create a sample callback from either channel. Connect the call and create a ticket to see the automatic update under **Resident messages**. Staff can also write a custom message there. Demo messages stay local.

For live messaging, enable named accounts and configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and the approved E.164 senders `GRAM_SMS_NUMBER` and/or `GRAM_WHATSAPP_NUMBER`. Set `GRAM_TWILIO_WEBHOOK_URL` to the exact public HTTPS URL ending in `/webhooks/twilio` and configure the provider to POST incoming messages to that URL. Route the webhook to this server through an HTTPS proxy. Automatic WhatsApp messages use the approved `GRAM_WHATSAPP_TEMPLATE` Content SID with one placeholder for the ticket reference. Custom WhatsApp messages are subject to the provider's customer service window. Keep provider credentials outside the repository.

Residents can opt into automated ticket updates in the web request form. Inbound messages enter the callback queue, where staff can read the original text and reply. SMS opt-out keywords are respected. The notification log distinguishes demo messages, pending messages and provider acceptance. Provider acceptance does not confirm delivery.
## Git and GitHub

This project is published to `https://github.com/PRATHAM1ST/grampanchayat-demo`. The local SQLite database and temporary browser files are excluded from Git.

To publish later changes from the project folder:

```powershell
git status
git add .
git commit -m "Describe the change"
git push origin main
```

To download the latest published changes:

```powershell
git pull origin main
```

The downloadable project ZIP does not include Git history. To update your existing checkout, copy the files from the changed-files ZIP over the matching paths, review the diff, and run the tests before committing. Preserve your local database and environment configuration. GitHub authentication is required only if you choose to push changes.

## Deploying to Vercel

The repository includes a Python Function at `api/index.py` and a rewrite for the browser's `/api/*` requests. Vercel serves the website assets from the project and sends API calls to the existing Python handlers. Pushes to `main` can trigger the connected Vercel project's Git deployment.

For a shared deployment, attach a Turso libSQL database and set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in the Vercel production environment. Set `GRAM_ADMIN_NAME` and `GRAM_ADMIN_PASSWORD` (at least 12 characters) to create the first named administrator in the empty database. After creating staff accounts, configure category owners. With no database or named-account configuration, the hosted demo starts each browser with six fictional Gujarati callbacks and three tickets. Changes survive refreshes and Vercel cold starts in that browser profile. Clearing site data resets the demo. For resident tracking, choose **Try sample resident** (6000000000). The simulated SMS displays a single-use OTP valid for five minutes. Verification opens all callbacks and tickets linked to that mobile number, including their public timelines. The resident session lasts one hour or until sign-out. WhatsApp and SMS are simulated in the staff workspace. Live incoming messages require shared storage and named accounts.

Set the Twilio WhatsApp sender, account SID and auth token described above. Set `GRAM_TWILIO_WEBHOOK_URL` to `https://YOUR-PRODUCTION-DOMAIN/webhooks/twilio` and enter that exact URL as the incoming message POST webhook for the same WhatsApp sender in Twilio. Redeploy after changing Vercel variables. If using the Twilio sandbox, join the sandbox from the handset first. A valid incoming help message receives a Gujarati reply containing the callback reference and private tracking code. The ticket sharing link includes the hosted tracking page. Outbound free-text replies require an open WhatsApp customer service window; automatic business updates require an approved content template.
