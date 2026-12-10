# SafeGuard: safeguarding management for Nigerian schools, colleges and universities

By the British School of Outdoor Education. It works with the CPD platform at trcncpd.com.

## What it does

| Need | How SafeGuard meets it |
|---|---|
| Reporting with poor or no signal | An offline-first phone app (PWA). A report made offline is encrypted on the phone and sent automatically once the phone is back online. Each report has its own ID, so a retry never creates a duplicate. |
| Learners afraid to speak | **Speak Up** lets learners report anonymously, on the web in English, Hausa, Yorùbá or Igbo, by **WhatsApp**, or by **USSD** on any phone. Each report gives a code and PIN, so the learner can follow progress and talk to the school in both directions. |
| 4-tier triage | 1 Pastoral, 2 Family engagement and positive discipline, 3 Urgent statutory referral, 4 Emergency. Each tier has a response time. Overdue cases are flagged and the right people get an email each day. |
| Allegations against staff | Sealed cases. Only the Head and Proprietor can see them, or only the Proprietor/Board if the allegation is about the Head. The CPO and other staff cannot see them. |
| Referral to the right agency | A routing engine for each state (36 states + FCT) gives the agencies to contact (State Ministry of Women Affairs, NAPTIP, Police JWC/Gender Desk, SARC, state GBV agency, NSCDC, TRCN, SUBEB/MoE), the law that applies (CRA/state CRL, VAPP/state law, TIP Act, Cybercrimes Act, UBE Act), and next steps such as the 72-hour SARC window. It also produces a printable referral packet and logs each referral and its outcome. |
| Contacts you can trust | National contacts are pre-loaded with their sources and marked **unverified**. The CPO phones each one, then clicks Verify. Schools add their own local contacts. |
| NDPA 2023 | Records are encrypted with AES-256-GCM, using a separate key for each institution. To open a record, the user must choose the lawful basis, and every read, change and export is logged with it. The audit log is hash-chained, so tampering is detected. Unusual activity starts a breach record with a 72-hour NDPC countdown. Platform admins cannot read cases. Case data is never cached on phones. |
| NPSSVFS compliance | School Safety Committee checklist, visitor/gate log, Child Protection Code of Conduct sign-off for all personnel (guards, drivers and vendors can sign on the CPO's phone), and a Speak Up poster with a QR code. |
| CPD integration (loops 1–4) | 1: staff readiness badges, combining Code of Conduct, required micro-courses and trcncpd.com certificates. 2: patterns (e.g. 2+ corporal-punishment reports in 30 days) automatically assign a 5-minute refresher to all staff. 3: guidance in the form for each concern type. 4: an inspection dossier for the MoE, SUBEB, NSSEC or NBTE. |

## Architecture
- `index.html` + `assets/`: the phone app. It is served at https://safeguard.bsoedu.org (GitHub Pages) and by the Worker itself at https://safeguard-api.john-180.workers.dev.
- `worker/src/`: the API (Cloudflare Worker + D1). `tools/bundle.sh` builds `dist/worker.js`, which is pasted into the Cloudflare editor.
- The safeguarding database is separate from the CPD platform. It reaches the CPD Worker (`trcn-ai-tutor`) only through a Cloudflare **service binding** named `CPD`, which is used for email and certificate status. No shared secrets.

## Worker settings
| Name | Type | Value |
|---|---|---|
| `DB` | D1 binding | `safeguard-vault` |
| `CPD` | Service binding | `trcn-ai-tutor` |
| `VAULT_KEY` | **Secret** | Generate it on the app's **Setup** page (it is made in your browser). Keep a sealed offline copy. If you lose it, the records cannot be read. |
| `AUTH_PEPPER` | **Secret** | Any long random text |
| `ADMIN_EMAILS` | Variable | Platform admins (they set up institutions; they cannot read cases) |
| `SITE_URL` | Variable | App address |
| `ALLOWED_ORIGINS` | Variable | App address(es), comma-separated |
| `WA_TOKEN`, `WA_APP_SECRET` (secrets), `WA_PHONE_ID`, `WA_VERIFY_TOKEN`, `WA_ALERT_TEMPLATE` | optional | WhatsApp Cloud API. Webhook: `https://<worker>/wa` |
| `USSD_PATH_TOKEN` (secret), `AT_USERNAME`, `AT_API_KEY` (secret), `AT_SENDER` | optional | Africa's Talking. USSD callback: `https://<worker>/ussd/<USSD_PATH_TOKEN>` |

Cron trigger: `0 6 * * *`. It sends overdue alerts, checks breach deadlines, detects patterns and applies retention. Note that pasting new code in the dashboard removes the cron trigger, so add it back each time.

## Before go-live (for the safeguarding lead)
1. Have native-speaker safeguarding experts review the Hausa, Yorùbá and Igbo text in `assets/js/i18n.js`.
2. Review the Code of Conduct and micro-courses in `assets/js/courses.js`.
3. Check the state law titles and years in `worker/src/rules.js` (any marked "confirm") with each State Ministry of Justice.
4. Each school verifies its referral directory.
5. Complete a DPIA under the NDPA, including where data is hosted: Cloudflare (D1) is outside Nigeria, so record the basis for the cross-border transfer.
