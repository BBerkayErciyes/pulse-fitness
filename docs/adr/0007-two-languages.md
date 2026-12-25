# ADR 0007: Two languages with typed message files and a language in the path

Status: accepted

## Context

The app has to work in English and Turkish, with English as the default. Texts appear in prerendered pages, client components, server actions, API answers, turnstile messages and e-mails. Some of these run without a page, for example a reminder sent by a scheduled job.

Pages are prerendered with Cache Components. Reading a cookie or the `Accept-Language` header to choose the language would make every page depend on the request.

## Decision

- The language is part of the path. All pages are under `src/app/[locale]`, and both languages are prerendered. English has no prefix, Turkish starts with `/tr`. `proxy.ts` rewrites `/pricing` to `/en/pricing` internally and redirects a typed `/en/pricing` to `/pricing`, so each page has one address per language.
- Server Components read the language with `next/root-params`, which also works inside `"use cache"`.
- Messages are TypeScript files in `src/i18n/messages`. A small translator fills in placeholders and picks plural forms. Client components receive only the message groups they need.
- Server actions return a message key with its values. API routes return error codes. The page that shows them translates them.
- The member's language is stored in `users.locale` and in the Supabase user metadata. It is set at sign-up and updated by the language switch. Reminders, account e-mails and turnstile messages use it. A turnstile that sends `Accept-Language` gets that language instead.
- Amounts stay in Turkish lira and times in Europe/Istanbul. Only their format changes.

`tests/unit/i18n.test.ts` fails if a key, a placeholder or a text is missing in one language, if a message is unused, or if source files outside the message files contain Turkish letters.

## Alternatives

- `next-intl` or a similar library. It offers more, such as ICU messages and translated paths. For two languages and one plural rule, the code we need is small, and it does not depend on how a library supports Cache Components.
- The language in a cookie, with the same address for both. Pages could no longer be prerendered as a whole, and search engines would see one language.
- Choosing the language from the browser on the first visit. The default should be English for everyone, and a redirect depending on a header is hard to cache.

## Consequences

- Turkish pages can be linked and indexed. The sitemap and the page metadata name both versions.
- Links have to use `src/i18n/link.tsx`, otherwise a Turkish visitor ends up on the English page.
- A third language needs a message file, legal texts, e-mail templates and a change to the check on `users.locale`. Languages with more than two plural forms need a different plural rule.
- Members who signed up before this change are stored as Turkish, because the app was only in Turkish.
- Names of Stripe products and texts typed by staff are shown as they were entered.
