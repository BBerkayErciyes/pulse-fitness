# ADR 0002: Freeze a membership by moving the renewal date

Status: accepted. Replaces the first design, which used `pause_collection`.

## Context

A member may freeze a yearly membership for a holiday. They should not lose paid days, should not enter while frozen, and should not be able to use the freeze to avoid paying.

The first design set `pause_collection` with `behavior: void`. That does not stop the billing cycle. A freeze that covered the renewal date voided the renewal invoice, which gave the member a free year. A freeze in the middle of a period only blocked entry, so the member lost paid days. There was no limit on how often a member could freeze.

## Decision

A freeze is a time window in our database plus a later renewal date in Stripe.

- `subscription_freezes` stores `frozen_from` and `frozen_until`. Entry is refused inside the window.
- The renewal moves by the length of the window: `trial_end = old period end + freeze length`, with `proration_behavior: none`. Stripe documents updating `trial_end` as a way to move the billing date of an existing subscription ([billing cycle](https://docs.stripe.com/billing/subscriptions/billing-cycle)).
- Early unfreeze sets `frozen_until` to now and `trial_end` to the old period end plus the time actually used.
- At most 30 days within any 365 days, counted per member and not per subscription. A started day counts as a whole day. Self-service is limited to the yearly plan; admins may freeze any plan within the same limit.
- Freezing is refused while a payment is overdue or a cancellation is scheduled.

Stripe reports such a subscription as `trialing` until the new renewal date. We sell no trials, so `trialing` is stored as `active`. The panels show "Donduruldu" while the window is open and "Aktif" afterwards.

### Keeping both systems consistent

The freeze is first committed as `pending`, which reserves the quota. The Stripe call carries the freeze id as idempotency key and writes the freeze to the subscription metadata. The sync that follows finds it there and marks the row `applied`. If the process dies in between, the webhook or the daily maintenance job does the same. If Stripe rejects the call, the pending row is deleted.

## Alternatives

- `pause_collection`: does not move the renewal date, see above.
- Cancel and re-create the subscription: loses history and needs a new payment authorisation.
- A coupon or credit for the frozen days: the member pays on the old date and entry still needs a window.

## Consequences

- Stripe creates an invoice of 0 when a freeze starts or ends early. Its line may be labelled as a trial. Member-facing text about this can be adjusted in the Stripe Dashboard.
- Stripe's "trial ending" e-mail must stay disabled, see the deploy guide.
- Stripe's own MRR report counts these subscriptions as 0 until they renew. The admin panel computes revenue from our table.
- The customer portal must not offer plan switching, because Stripe can end a trial, and so a freeze extension, when the plan changes.
- `trial_end` cannot be more than two years after the billing cycle anchor. With 30 days per year on a yearly plan this is not reached.
