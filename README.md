# Pulse Fitness

[![CI](https://github.com/BBerkayErciyes/pulse-fitness/actions/workflows/ci.yml/badge.svg)](https://github.com/BBerkayErciyes/pulse-fitness/actions/workflows/ci.yml)

A membership and door access system for a gym. Members buy a subscription, open a QR code on their phone and pass a turnstile. Staff look up members and record entries by hand. Admins manage subscriptions, turnstiles and failed payment events.

The interface, e-mails and turnstile messages are in English and Turkish. English is the default; Turkish pages are under `/tr`. The gym is fictional and the legal texts are demo texts.

| Member panel | Frozen membership | Turnstile simulator |
| --- | --- | --- |
| <img src="docs/screenshots/dashboard-qr-mobile-light.png" width="220" alt="Member panel with a QR code"> | <img src="docs/screenshots/dashboard-frozen-mobile-light.png" width="220" alt="Member panel of a frozen membership"> | <img src="docs/screenshots/simulator-desktop-light.png" width="460" alt="Turnstile simulator"> |

![Admin panel with member list and statistics](docs/screenshots/admin-members-desktop-light.png)

More pictures are in [docs/screenshots](docs/screenshots).

## What it does

**Members**

- Sign up with e-mail confirmation and versioned legal consents, reset or change the password, change the e-mail address
- Buy a monthly or yearly plan through Stripe Checkout; update the card or cancel in the Stripe customer portal
- Open a QR code that is valid for 30 seconds and one entry
- Freeze a yearly membership for up to 30 days within 365 days; the renewal date moves by the same time
- See invoices, also after the membership has ended, and delete the account
- Switch between English and Turkish; later e-mails follow the choice

**Staff and admins**

- Search members, see their subscription, entries, freezes and consents
- Record an entry by hand, with the same membership rules as the turnstile
- Admins only: revenue figures, freeze, cancel, CSV export, turnstile keys, retry of failed payment events

**Background jobs**

- E-mail reminders three days before a renewal or an end date, and after a failed payment
- A daily job that repairs missed webhooks and deletes old records

## Entry rules

| Situation | Turnstile |
| --- | --- |
| Active subscription | Opens |
| Payment failed | Opens for 7 more days, then stays closed |
| Frozen | Closed until the freeze ends |
| Set to cancel | Opens until the paid period ends |
| Period over, renewal not confirmed yet | Opens for 3 more days, in case the webhook is late |
| Same code again, or a new code within 5 minutes | Closed |
| Server or database error | Closed |

All of them are in [`src/lib/access/rules.ts`](src/lib/access/rules.ts), except code reuse and the five minute block, which need the entry log and are in [`gate-decision.ts`](src/lib/access/gate-decision.ts).

## Architecture

```mermaid
flowchart LR
  member["Member (browser)"]
  staff["Staff and admin (browser)"]
  gate["Turnstile controller"]

  subgraph app["Next.js application"]
    proxy["proxy.ts: session refresh, language, redirects"]
    pages["Pages and server actions"]
    api["Route handlers: QR, gate, webhook, cron"]
  end

  subgraph supabase["Supabase"]
    auth["Auth"]
    db[("Postgres with RLS")]
    cron["pg_cron and pg_net"]
  end

  stripe["Stripe"]
  resend["Resend"]

  member --> proxy
  staff --> proxy
  proxy --> pages
  member -->|sign in| auth
  member -->|request QR| api
  gate -->|scanned code and device key| api
  pages --> db
  api --> db
  pages <-->|Checkout, portal, freeze, cancel| stripe
  stripe -->|signed webhooks| api
  cron -->|daily, with secret| api
  api --> resend
```

Built with Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Drizzle ORM, Supabase and Stripe Billing.

### Payment

1. The client sends a plan name, never a price. The server picks the price, closes older open checkout sessions of the member and creates a new one. This runs under a lock per member, so two tabs cannot lead to two subscriptions.
2. Stripe sends a webhook. The handler checks the signature, takes only the subscription id from it, reads the subscription from Stripe and stores the result.
3. The panel and the turnstile read the stored copy. They never wait for Stripe.

### Entry

1. The panel asks for a code. The server checks the membership and signs a token with a random id and a 30 second lifetime.
2. The turnstile posts the scanned code with its device key to `/api/gate/verify`.
3. The server checks the signature, takes a lock for this member, checks the membership again and writes the result to the log. A unique index allows one granted entry per code.
4. The controller opens only if the answer contains `"action": "open"`.

## Decisions and trade-offs

| Decision | Reason | Price |
| --- | --- | --- |
| [Stripe is the source of truth](docs/adr/0001-stripe-as-source-of-truth.md) | Event order and duplicates stop mattering | One Stripe call per webhook |
| [A freeze moves the renewal date](docs/adr/0002-freeze-with-trial-end.md) | Pausing collection gave away paid time or took it | Stripe calls the subscription `trialing`; the app has to translate |
| [The server connects as database owner, RLS guards the public API](docs/adr/0003-database-access.md) | Locks and transactions across tables | Server code must check permissions itself |
| [Short signed codes, checked again at the gate](docs/adr/0004-gate-access.md) | A copied code is of little use, a cancellation works at once | The gate needs a network connection |
| [CSP without nonces](docs/adr/0005-content-security-policy.md) | Pages stay prerendered | Inline scripts are allowed |
| [A small fake Stripe server for tests](docs/adr/0006-fake-stripe.md) | Runs offline and without keys, including checkout pages | It has to be kept in line with Stripe |
| [Typed message files and a language in the path](docs/adr/0007-two-languages.md) | Pages stay prerendered in both languages, missing texts fail a test | No ICU message format, links need a wrapper |

## Run the demo

You need Node.js 24 and Docker. The first start downloads the Supabase images. No Stripe, Supabase or Resend account is needed.

```bash
npm ci
npx supabase start
npm run demo
```

Open http://localhost:3000. The command applies the migrations, starts a fake Stripe server, creates invented members and starts the app. It uses only `.env.demo` and refuses to touch a database that is not on this machine. E-mails arrive in the local inbox at http://localhost:54324.

All demo accounts use the password `demo-pulse-2026`:

| Account | State |
| --- | --- |
| `admin@demo.example.com` | Admin |
| `staff@demo.example.com` | Front desk staff |
| `member@demo.example.com` | Active yearly membership |
| `frozen@demo.example.com` | Frozen membership |
| `past-due@demo.example.com` | Payment failed two days ago |
| `canceled@demo.example.com` | Canceled membership |
| `new@demo.example.com` | No membership yet |

The turnstile simulator is at http://localhost:3000/simulator. It sends codes through the same endpoint as real hardware and exists only when `DEMO_MODE=1`.

To run the app against your own Supabase and Stripe test accounts, follow the [deploy guide](docs/deploy.md).

## Tests

| Command | What it checks | Needs |
| --- | --- | --- |
| `npm run lint`, `npm run typecheck` | Code style and types | Nothing |
| `npm test` | Entry rules, freeze arithmetic, state machine, webhook parsing, CSV, complete translations | Nothing |
| `npm run test:rls` | What each role may read and write through the public API, on every table | Local Supabase |
| `npm run test:integration` | Webhooks, freeze, checkout, gate, account deletion, jobs against Postgres | Local Supabase |
| `npm run test:e2e` | Main flows in a browser, desktop and phone | Local Supabase, `npm run demo:build` |
| `npm run screenshots` | Opens pages of the running demo, reports overflow and console errors, writes the pictures | Running demo |

Before the first database test, run `npm run db:migrate:local`; before the first browser test, `npx playwright install chromium`. GitHub Actions runs everything except the screenshots on each push. Its build job has no environment variables, so a build never needs real keys.

## Project layout

```
src/app/[locale]   pages and server actions, in both languages
src/app/api        route handlers
src/i18n           messages, translator, date and money formats
src/lib/access     entry rules, QR tokens, gate decision, device keys
src/lib/subscriptions  Stripe sync, state machine, freeze
src/lib/billing    checkout, plans
src/lib/webhooks   event processing
src/db             Drizzle schema, locks
drizzle            SQL migrations, including RLS and scheduled jobs
scripts            demo, fake Stripe, setup of hosted services
tests              unit, integration, end-to-end
docs               decisions, deploy guide, screenshots
```

## Data retention

The daily job deletes entry logs after 365 days, processed payment events after 90 days and failed ones after 365 days. Deleting an account cancels the Stripe subscription first, then removes the profile, consents and subscription. Entry logs stay without a name until they expire. The Stripe customer is kept because invoices have to be retained.

## Known limits

- The app has been tested with a local Supabase stack and the fake Stripe server. The freeze was designed from the Stripe documentation and has not been run against a Stripe test account yet.
- No physical turnstile has been connected. Without a network connection the turnstile stays closed and staff have to help.
- A phone screenshot passed on within 30 seconds works once if the member has not entered in the last five minutes. The system does not check who holds the phone.
- Changing the e-mail address or password in the app asks for the current password. Someone who has stolen a session could still call the Supabase Auth API directly, which does not ask for it.
- If a member manages to pay twice, the second subscription is reported to the admin and has to be refunded by hand.
- There is one gym, one currency and one time zone (Europe/Istanbul).
- The legal texts are placeholders and have not been reviewed by a lawyer.
- There is no error tracking service; errors go to the server log.
