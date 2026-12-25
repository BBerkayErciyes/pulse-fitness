# ADR 0004: Short signed codes, checked again at the gate

Status: accepted

## Context

A QR code on a phone is easy to copy. A turnstile controller is a simple device on the gym network, and its key can be read by someone with physical access.

## Decision

- The code is a signed token (HS256) with the member id, a random id and a lifetime of 30 seconds. It contains no personal data.
- The gate does not trust the code alone. The server reads the membership again when the code is scanned, so a cancellation, freeze or overdue payment works at once.
- One code opens once. A unique index on granted entries enforces this in the database.
- The same member cannot enter twice within five minutes. Without this rule a member could create one code after another for friends.
- Scans of one member are handled one at a time with an advisory lock, so two gates cannot both accept.
- Each turnstile has its own key. Only the hash is stored, and one device can be revoked without touching the others. A single shared key remains possible for older installations.
- Every answer has an `action`. The controller opens on `open` and on nothing else, so any error keeps the door closed.
- Each scan is logged, including refused ones.

## Alternatives

- Verify the token on the device. This works offline, but needs the signing key or a public key on the device and cannot see cancellations or reuse at another gate.
- A code that never changes, like a printed card. It is easy to share and hard to revoke.

## Consequences

- The gate needs the network. During an outage staff open the door by hand.
- A member who leaves and returns within five minutes needs the front desk, unless the exit is free and the entry is recorded later.
- A code passed on within its 30 seconds works once. Checking the person would need a photo on the gate display or staff at the door.
