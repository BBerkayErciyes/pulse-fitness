import { expect, linkFromEmail, login, newEmail, openDialog, PASSWORD, scan, showQr, test } from "./helpers";

test("sign up, confirm, buy a membership and enter once", async ({ page, request, sql }) => {
  const email = newEmail();
  await page.goto("/signup");
  await page.getByLabel("First name", { exact: true }).fill("Eda");
  await page.getByLabel("Last name").fill("Newcomer");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Thank you for signing up.")).toBeVisible();

  await page.goto(await linkFromEmail(email, /^Confirm your Pulse Fitness account$/));
  await page.waitForURL("**/dashboard");
  await page.getByRole("link", { name: "See the plans" }).click();
  await page.getByRole("button", { name: "Get started" }).first().click();
  await page.getByRole("button", { name: "Confirm payment" }).click();
  await page.waitForURL("**/dashboard?success=true");
  await expect(page.getByText("Welcome aboard!")).toBeVisible();

  const token = await showQr(page);
  expect(await scan(request, token)).toMatchObject({ action: "open" });
  expect(await scan(request, token)).toMatchObject({ action: "deny", reason: "token_already_used" });
  await page.reload();
  await expect(page.getByText("Entered", { exact: true })).toBeVisible();

  await sql`DELETE FROM public.access_logs WHERE user_id = (SELECT id FROM auth.users WHERE email = ${email})`;
  await sql`DELETE FROM auth.users WHERE email = ${email}`;
});

test("an abandoned payment changes nothing", async ({ page, account }) => {
  const member = await account();
  await login(page, member.email);
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Get started" }).last().click();
  await page.getByRole("button", { name: "Never mind" }).click();
  await expect(page.getByText("your card was not charged")).toBeVisible();
  await expect(page.getByText("You have no membership plan yet.")).toBeVisible();
});

test("missing consents are asked for before buying, then the member returns to the plans", async ({ page, account }) => {
  const member = await account({ consents: false });
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(member.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard/consents");
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Get started" }).first().click();
  await page.waitForURL("**/dashboard/consents?next=/pricing");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
  await page.waitForURL("**/pricing");
});

test("freeze closes the gate and unfreeze opens it again", async ({ page, request, account }) => {
  const member = await account({ plan: "yearly" });
  await login(page, member.email);
  const token = await showQr(page);

  const dialog = await openDialog(page, page.getByRole("button", { name: "Freeze membership" }));
  await dialog.getByRole("slider").fill("10");
  await expect(dialog.getByText("10 days", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Freeze" }).click();
  await expect(page.getByText("Frozen", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create entry QR code" })).toBeHidden();
  // The code was issued before the freeze and is still fresh.
  expect(await scan(request, token)).toMatchObject({ action: "deny", reason: "subscription_frozen" });

  await page.getByRole("button", { name: "End the freeze" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  expect(await scan(request, await showQr(page))).toMatchObject({ action: "open" });
});

test("the monthly plan has no self-service freeze", async ({ page, account }) => {
  const member = await account({ plan: "monthly" });
  await login(page, member.email);
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Freeze membership" })).toHaveCount(0);
});

test("a cancellation in the portal shows up, and invoices stay available", async ({ page, account }) => {
  const member = await account({ plan: "monthly" });
  await login(page, member.email);
  await page.getByRole("button", { name: "Manage membership" }).click();
  await page.getByRole("button", { name: "Cancel at period end" }).click();
  await page.getByRole("link", { name: "Back to the site" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("and will not renew")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("link", { name: "My invoices" }).click();
  await expect(page.getByText("Paid")).toBeVisible();
});
