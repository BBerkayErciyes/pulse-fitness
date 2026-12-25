# ADR 0006: A small fake Stripe server for tests and the demo

Status: accepted

## Context

The difficult parts of this app are the ones between Stripe and the database: late, repeated or lost webhooks, two tabs paying at once, a process that dies between two systems. They should be tested on every push, and the demo should run without a Stripe account.

## Decision

`scripts/fake-stripe` implements the part of the Stripe API this app calls, including a checkout page, a customer portal and signed webhooks. The real Stripe SDK talks to it through `STRIPE_API_BASE`. Extra `/test/` routes create states that are hard to reach otherwise, for example a change without a webhook.

`STRIPE_API_BASE` is accepted only together with a test key (`sk_test_`), so a live key can never be sent to another host.

## Alternatives

- Mocking the SDK in each test. The checkout redirect, signatures and idempotency keys would not be tested, and there would be no demo.
- `stripe-mock` from Stripe. It returns fixed examples and keeps no state.
- Stripe test mode with test clocks. This is the most faithful option, but needs a secret in CI and a network connection.

## Consequences

- The server shows how we understand Stripe, not how Stripe behaves. Its rules for `trial_end` and `cancel_at` follow the documentation. Before a release, the checklist in the [deploy guide](../deploy.md) has to be done once in Stripe test mode.
