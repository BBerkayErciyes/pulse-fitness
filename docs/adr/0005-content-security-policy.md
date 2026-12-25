# ADR 0005: Content Security Policy without nonces

Status: accepted

## Context

A strict policy allows inline scripts only with a nonce that changes with every response. Next.js writes inline scripts into each page to transfer data. The pages of this app are prerendered, completely or as a shell, and a stored page cannot contain a fresh nonce.

## Decision

The policy is sent as a static header from `next.config.ts`. Scripts, styles, images and connections are limited to the app itself and the Supabase API. Frames, plugins and foreign form targets are blocked. `script-src` contains `'unsafe-inline'`.

## Consequences

- The policy stops scripts from other hosts, clickjacking and sending form data elsewhere. It does not stop injected inline scripts.
- Against those, the app relies on React escaping. It uses `dangerouslySetInnerHTML` only for the constant theme script.
- If the app later shows content written by others as HTML, this decision has to be revisited, with nonces and rendering per request.
