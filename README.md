# ગ્રામ સેતુ · Gram Setu

ગુજરાતના ગ્રામજનો માટે ફોન આધારિત પંચાયત સહાય કેન્દ્રનો સ્થાનિક પ્રોટોટાઇપ. રહેવાસી ફોનની વિનંતી કરે છે, સહાયક સમસ્યા સાંભળીને ટિકિટ બનાવે છે, અને કામ થયા પછી રહેવાસી પરિણામની પુષ્ટિ કરે છે. નવાપુરા આ ડેમો માટેનું કાલ્પનિક ગામ છે.

## Run locally

Use Python 3.11 or later. No package installation is needed.

```powershell
python server.py
```

Open [Gram Setu](http://127.0.0.1:8765). The site opens in Gujarati. The language menu also offers English and Hindi. Gujarati and Hindi use pre-generated narrated clips for the main resident screens and common tracking states. Playback uses local MP3 assets. English uses browser speech. Case notes and private codes are not sent to the voice provider. Free-text notes stay in the language in which they were entered.

## Try the workflow

1. Request a callback using a fictional mobile number. Keep the reference and private access code.
2. Open **કર્મચારી કાર્યસ્થળ** in the footer. Choose **ફોન સહાયક**. Record a connected call, read the issue summary back, create a ticket for each issue, then finish the callback.
3. Enter as the assigned official. Review the ticket, record progress, provide a next-update date, and report completion. Staff can attach a photo or keep a note internal.
4. Track the reference as the resident. Confirm the outcome, dispute it, or request another call.
5. Use the supervisor workspace to review disputes, reassign cases, configure ownership, or close a confirmed case.

The local demo offers role selection. To use named staff accounts, stop the server, run `python server.py --setup-admin`, then restart. Sign in as the admin to create individual staff accounts and configure each category's owners. Use a fresh database for a new pilot. Set `GRAM_DB` to select its path.

## Interface references

The site uses the official UX4G 2.0.8 HTML stylesheet with button, form control, and alert components. The mobile layouts, visual hierarchy, and regional type follow the DBIM toolkit and the GIGW accessibility and quality guidance. The village photograph is generated for the fictional Navapura demo. A live rollout requires formal review of the full GIGW checklist and approved Panchayat identity.

- [UX4G components](https://www.ux4g.gov.in/components)
- [UX4G HTML installation](https://doc.ux4g.gov.in/category/getting-started.php)
- [DBIM mobile app guidance](https://dbimtoolkit.digifootprint.gov.in/dbim-applications?type=mobile_apps&slug=user-interface-and-user-experience-ui--ux-design)
- [GIGW 3.0 guidelines](https://guidelines.india.gov.in/guidelines/)

## Verification

```powershell
python -m unittest -v test_workflow
```

The tests create temporary databases. Local application records persist in `panchayat.sqlite3`. The service binds to loopback. Calls are made manually. The prototype does not send SMS, dial residents automatically, or connect to government systems. A live rollout requires the Panchayat's approved desk details, operators, service commitments, hosting with HTTPS, backups and retention settings.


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

The first-time setup for this folder has already been completed. GitHub authentication must be available through Git Credential Manager or your configured Git credential helper.

## Deploying to Vercel

The repository includes a Python Function at `api/index.py` and a rewrite for the browser's `/api/*` requests. Vercel serves the website assets from the project and sends API calls to the existing Python handlers. Pushes to `main` can trigger the connected Vercel project's Git deployment.

The Vercel Function currently puts SQLite in `/tmp`, which is temporary server storage. It supports a deployment preview, but tickets, accounts, and settings are not guaranteed to survive a cold start or be shared across Function instances. Before using the hosted app with real residents, connect a persistent database and migrate the SQLite data layer. The local Python server continues to use the project SQLite file.

For Vercel deployment troubleshooting, check the project’s latest deployment build and function logs in the Vercel dashboard. The Vercel CLI in this workspace currently has an invalid login token, so it cannot inspect or deploy to the connected Vercel project until its CLI authentication is refreshed.
