# ADR 0001: Stripe is the source of truth for subscriptions

Status: accepted

## Context

Subscription state changes in several places: Checkout, the customer portal, the Stripe Dashboard, renewals, failed payments and our own admin panel. The turnstile needs an answer in milliseconds and must keep working while Stripe is unreachable.

## Decision

The `subscriptions` table is a copy of the current Stripe state. Nothing in the app edits it directly.

- A webhook only tells us which subscription changed. The handler re-reads that subscription from Stripe and stores the result, so event order does not matter.
- An advisory lock per subscription is taken before the read. Of two concurrent syncs, the one that writes last also read last.
- Admin and member actions change Stripe first and store the object Stripe returns.
- `webhook_events` makes processing idempotent. The claim, the sync and the final status are one transaction. Transient errors roll everything back and return 500, so Stripe retries. Permanent errors are stored as `failed`, answered with 200 and can be retried from the admin panel.
- A daily maintenance job re-reads subscriptions whose period has ended, in case a webhook was lost.

## Consequences

- The gate never calls Stripe.
- Every webhook costs one Stripe API call, made while a database transaction is open. The SDK timeout is lowered to 10 seconds to bound this.
- An `active` row is trusted for 3 days past its period end, which matches how long Stripe retries webhooks. After that, entry is refused.
- Because we store snapshots, any live status can follow any other. Only `canceled` is final.
