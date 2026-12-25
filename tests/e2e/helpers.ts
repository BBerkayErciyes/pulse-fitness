import { randomUUID } from "node:crypto";
import { expect, test as base, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { connectLocal, createUser, fakeStripe } from "../../scripts/lib/local.mjs";

export { fakeStripe };
export const PASSWORD = "e2e-password-1";
export const newEmail = () => `e2e-${randomUUID()}@example.com`;

interface Account {
  id: string;
  email: string;
  name: string;
}

export interface Fixtures {
  sql: ReturnType<typeof connectLocal>;
  /** Creates a confirmed account; removed again after the test. */
  account: (options?: { role?: "member" | "staff" | "admin"; plan?: "monthly" | "yearly"; consents?: boolean }) => Promise<Account>;
}

export const test = base.extend<Fixtures>({
  sql: async ({}, provide) => {
    const sql = connectLocal({ max: 1 });
    await provide(sql);
    await sql.end();
  },
  account: async ({ sql }, provide) => {
    const ids: string[] = [];
    await provide(async ({ role = "member", plan, consents = true } = {}) => {
      const email = newEmail();
      // Unique, so the admin tests can search for it.
      const lastName = `Test${[...randomUUID()].filter((c) => /[a-f]/.test(c)).join("")}`;
      const id = await createUser(sql, { email, password: PASSWORD, firstName: "Eda", lastName, role, consents } as never);
      ids.push(id);
      if (plan) {
        const customer = await fakeStripe("POST", "/v1/customers", { email, metadata: { user_id: id } });
        await sql`UPDATE public.users SET stripe_customer_id = ${customer.id} WHERE id = ${id}`;
        await fakeStripe("POST", "/test/subscriptions", { customer: customer.id, price: `price_demo_${plan}`, metadata: { user_id: id } });
        // Arrives through the app's own webhook endpoint.
        await expect
          .poll(async () => (await sql`SELECT 1 FROM public.subscriptions WHERE user_id = ${id}`).length)
          .toBe(1);
      }
      return { id, email, name: `Eda ${lastName}` };
    });
    await sql`DELETE FROM public.access_logs WHERE user_id = ANY(${ids})`;
    await sql`DELETE FROM auth.users WHERE id = ANY(${ids})`;
  },
});
export { expect };

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
}

/** Opens a dialog; repeats the click if the page was not interactive yet. */
export async function openDialog(page: Page, button: Locator) {
  const dialog = page.getByRole("alertdialog");
  await expect(async () => {
    await button.click({ timeout: 2000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  return dialog;
}

/** Presses the QR button and returns the token inside the code. */
export async function showQr(page: Page): Promise<string> {
  const response = page.waitForResponse("**/api/access/generate");
  await page.getByRole("button", { name: "Create entry QR code" }).click();
  const { token } = await (await response).json();
  await expect(page.getByLabel("Entry QR code")).toBeVisible();
  return token;
}

export async function scan(request: APIRequestContext, token: string) {
  const res = await request.post("/api/gate/verify", {
    headers: { authorization: `Bearer ${process.env.GATE_API_KEY}` },
    data: { token, gate_id: "e2e" },
  });
  return res.json() as Promise<{ action: string; reason: string | null }>;
}

/** The link in the newest e-mail to this address, from the local Mailpit. */
export async function linkFromEmail(address: string, subject: RegExp): Promise<string> {
  const api = "http://127.0.0.1:54324/api/v1";
  let link = "";
  await expect
    .poll(async () => {
      const found = await (await fetch(`${api}/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json();
      const mail = found.messages.find((m: { Subject: string }) => subject.test(m.Subject));
      if (!mail) return "";
      const { HTML } = await (await fetch(`${api}/message/${mail.ID}`)).json();
      link = HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/)?.[1]?.replaceAll("&amp;", "&") ?? "";
      return link;
    })
    .not.toBe("");
  return link;
}
