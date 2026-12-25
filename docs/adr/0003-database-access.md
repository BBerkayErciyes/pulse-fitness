# ADR 0003: The server uses the owner connection, RLS guards the public API

Status: accepted

## Context

Supabase exposes the `public` schema over HTTP. The key for it is in the browser, so anyone with an account can call this API directly. The application also needs transactions, advisory locks and writes that no member may make, for example storing a subscription.

## Decision

There are two ways to the data, with different protection.

- **Server code** uses Drizzle with the database owner. RLS does not apply. Each page, action and route checks the session and role itself (for the admin panel in `requireStaff` and `requireAdmin`) and takes ids of the member's own data from the session, not from the request.
- **The public API** is limited by table grants, column grants and RLS policies. Members can read their own rows and change only their name and phone number. Staff can read members, subscriptions and entries. Tables such as `webhook_events`, `gate_devices` and `rate_limits` are not reachable at all, and new tables are private by default.

Roles are read from the database on each request and are not part of the session token, so removing a role takes effect at once. A trigger rejects role changes that come through the public API, even if a later grant would allow them.

## Alternatives

- Use the Supabase client with the member's token everywhere. RLS would then protect all reads, but the transactions and locks that prevent double payments and double entries are not possible over that API.
- Use the service role key. It has the same power as the owner connection, without transactions.

## Consequences

- A missing check in server code is a real hole; RLS does not catch it. The end-to-end tests cover the role boundaries of the admin panel for this reason.
- `scripts/test-rls.sql` fails when a table has no RLS or when a role can read or write more than listed there.
