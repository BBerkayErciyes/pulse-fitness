# Deploy guide

This guide sets up the app on Vercel with a hosted Supabase project and Stripe. Any host that runs Next.js works in the same way. Start with a Stripe test account and a separate Supabase project.

## 1. Supabase

1. Create a project. Copy the values listed in `.env.example` to `.env.local`.
2. Apply the migrations. They create the tables, RLS policies and two scheduled jobs.

   ```bash
   npm run db:migrate
   ```

3. Check that all tables are protected. The script runs in a transaction and rolls it back, but use it on a test project only.

   ```bash
   node scripts/run-sql.mjs scripts/test-rls.sql
   ```

4. Verify a sender domain in Resend, then set up the e-mail templates and SMTP. Without `--apply` the command only shows what would change.

   ```bash
   npm run auth:configure
   npm run auth:configure -- --apply
   ```

5. In the Supabase Dashboard under Authentication, URL Configuration, set the site URL and add `https://<domain>/**` to the redirect URLs.

### Upgrading an existing database

Migration `0010` adds constraints as `NOT VALID`. They apply to new and changed rows, and old rows are not checked. Make a backup before you migrate, and deploy the new code directly after the migration, because it narrows what the public API may read.

Freezes made with the earlier `pause_collection` design are not converted. Before the update, end them in the old version, or remove the pause in the Stripe Dashboard.

Migration `0013` adds the language of each member. Existing members are set to Turkish, new ones get the language of the page they sign up on. Run `npm run auth:configure -- --apply` again after the update, because the account e-mails now exist in both languages.

The legal pages have new addresses: `/legal/distance-sales`, `/legal/privacy` and `/legal/health-declaration`. Update links to the old ones.

## 2. Stripe

1. Create a product with a monthly price and one with a yearly price. Put the price ids into `STRIPE_PRICE_MONTHLY` and `STRIPE_PRICE_YEARLY`. The interval of the price decides whether members may freeze it themselves.
2. Create a webhook endpoint for `https://<domain>/api/webhooks/stripe` with these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `customer.subscription.paused`
   - `customer.subscription.resumed`
3. Under Billing, Customer portal: allow updating the payment method and canceling at the end of the period. **Turn off switching plans.** A plan change can end a trial, and the app uses the trial end to store the freeze extension.
4. Under Billing, Subscriptions and e-mails: **turn off the reminder for ending trials.** Members whose freeze moved the renewal date would receive it.
5. Decide what happens after the last failed payment attempt. The turnstile closes 7 days after the first failure in any case. Canceling the subscription is the clearest choice.

Check first that Stripe supports businesses in your country.

## 3. Application

1. Set the variables of `.env.example` in the host. Leave out `DIRECT_URL` and `SUPABASE_ACCESS_TOKEN`, which are only for your computer. Leave `DEMO_MODE` and `STRIPE_API_BASE` empty.
2. Use new random values for `ACCESS_TOKEN_SECRET` and `CRON_SECRET`.
3. `APP_URL` and the price ids are read during the build. Build again after changing them.
4. Deploy, sign up with your own address and make yourself admin:

   ```bash
   npm run admin:set-role -- you@example.com admin
   ```

5. Connect the scheduled jobs. This stores the address and the secret in Supabase Vault. Both jobs, reminders and maintenance, use them.

   ```bash
   npm run reminders:setup -- --url https://<domain>
   npm run reminders:setup -- --status
   ```

## 4. Turnstiles

1. Create a key for each device under Turnstiles in the admin panel. It is shown once.
2. Test the connection from the device network:

   ```bash
   curl -H "X-Gate-Key: <key>" https://<domain>/api/gate/verify
   ```

3. Configure the controller to send each scan:

   ```
   POST /api/gate/verify
   X-Gate-Key: <key>
   Content-Type: application/json

   {"token": "<scanned text>"}
   ```

   The `message` in the answer is in the member's language. Send `Accept-Language: en` or `tr` to always get the same one.

   Scanners that cannot build JSON may send the scanned text as `text/plain`. Open the door only for `"action": "open"`. Treat timeouts and all other answers as closed.

## 5. Checks in Stripe test mode

The automated tests use a fake Stripe server. Do these steps once with a real test account before accepting payments:

- [ ] Buy each plan with the card `4242 4242 4242 4242`. The panel shows the membership.
- [ ] Freeze a yearly membership for 10 days. In Stripe, the next invoice is 10 days later and nothing was charged.
- [ ] End the freeze early. The next invoice date is the old one plus the time used.
- [ ] Use a test clock to pass the new renewal date. The full price is charged and the subscription is `active`.
- [ ] Cancel in the portal during a freeze. The subscription ends at the moved date.
- [ ] Let a renewal fail with the card `4000 0000 0000 0341`. Entry works for 7 days, then stops.
- [ ] Delete the account. The subscription is canceled in Stripe.

## 6. Operation

- Look at Events in the admin panel regularly. Each entry there is a payment event that needs a person, for example a second subscription to refund.
- The daily jobs run at 02:15 and 06:00 UTC. `npm run reminders:setup -- --status` shows the last runs.
- To replace `ACCESS_TOKEN_SECRET`, change it and deploy. Codes that are open at that moment stop working, and members create a new one.
