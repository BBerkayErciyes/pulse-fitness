// Helpers for the demo seed and the tests. They write straight to the
// database, so they only ever run against the local Supabase stack.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function connectLocal(options = {}) {
  const url = process.env.DATABASE_URL;
  if (!url || !LOCAL_HOSTS.has(new URL(url).hostname)) {
    throw new Error("Refusing to run: DATABASE_URL is not a local database (use .env.demo)");
  }
  return postgres(url, { max: 4, onnotice() {}, ...options });
}

/** Current legal documents, read from the source so this never drifts from the app. Run from the repository root. */
export const LEGAL_DOCUMENTS = [
  ...readFileSync("src/lib/legal/documents.ts", "utf8").matchAll(
    /id: "([^"]+)",[\s\S]*?version: "([^"]+)"/g,
  ),
].map(([, id, version]) => ({ id, version }));

/** Creates a confirmed account that can sign in, with profile and consents. */
export async function createUser(sql, { email, password, firstName = "Test", lastName = "Member", phone = null, role = "member", createdAt = new Date(), consents = true, locale = "en" }) {
  const id = randomUUID();
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current)
      VALUES ('00000000-0000-0000-0000-000000000000', ${id}, 'authenticated', 'authenticated', ${email},
        extensions.crypt(${password}, extensions.gen_salt('bf', 6)), ${createdAt},
        '{"provider":"email","providers":["email"]}',
        ${tx.json({ first_name: firstName, last_name: lastName, phone, locale })}, ${createdAt}, ${createdAt}, '', '', '', '', '')`;
    await tx`
      INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
      VALUES (${id}, ${id}, ${tx.json({ sub: id, email, email_verified: true })}, 'email', ${createdAt}, ${createdAt})`;
    // The signup trigger created the profile.
    await tx`UPDATE public.users SET created_at = ${createdAt}, role = ${role} WHERE id = ${id}`;
    if (consents) {
      for (const doc of LEGAL_DOCUMENTS) {
        await tx`INSERT INTO public.user_consents (user_id, document, version, accepted_at) VALUES (${id}, ${doc.id}, ${doc.version}, ${createdAt})`;
      }
    }
  });
  return id;
}

/** Calls the fake Stripe server with nested parameters in Stripe's form encoding. */
export async function fakeStripe(method, path, params = {}) {
  const body = new URLSearchParams();
  const add = (prefix, value) => {
    if (value === undefined || value === null) return;
    if (typeof value === "object") for (const [k, v] of Object.entries(value)) add(prefix ? `${prefix}[${k}]` : k, v);
    else body.append(prefix, String(value));
  };
  add("", params);
  const res = await fetch(`${process.env.STRIPE_API_BASE}${path}`, {
    method,
    headers: { authorization: "Bearer sk_test_fake" },
    ...(method === "GET" ? {} : { body }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`fake Stripe ${method} ${path}: ${json.error?.message}`);
  return json;
}
