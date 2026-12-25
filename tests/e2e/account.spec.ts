import { expect, fakeStripe, linkFromEmail, login, newEmail, PASSWORD, test } from "./helpers";

test("reset a forgotten password by e-mail", async ({ page, account }) => {
  const member = await account();
  await page.goto("/forgot-password");
  await page.getByLabel("E-mail").fill(member.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await linkFromEmail(member.email, /^Reset your Pulse Fitness password$/));
  await page.getByLabel("New password", { exact: true }).fill("another-password-2");
  await page.getByLabel("New password (repeat)").fill("another-password-2");
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL("**/dashboard");
  await page.context().clearCookies();
  await login(page, member.email, "another-password-2");
});

test("change the password only with the current one", async ({ page, account }) => {
  const member = await account();
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const change = async (current: string) => {
    const form = page.locator("form", { has: page.getByRole("button", { name: "Change password" }) });
    await form.getByLabel("Current password").fill(current);
    await form.getByLabel("New password", { exact: true }).fill("another-password-2");
    await form.getByLabel("New password (repeat)").fill("another-password-2");
    await form.getByRole("button", { name: "Change password" }).click();
  };
  await change("not-my-password");
  await expect(page.getByText("Your current password is wrong.")).toBeVisible();
  await change(PASSWORD);
  await expect(page.getByText("Your password was changed.")).toBeVisible();
  await page.context().clearCookies();
  await login(page, member.email, "another-password-2");
});

test("change the e-mail address after both addresses confirm", async ({ page, account }) => {
  const member = await account();
  const next = newEmail();
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const form = page.locator("form", { has: page.getByRole("button", { name: "Change e-mail" }) });
  await form.getByLabel("New e-mail").fill(next);
  await form.getByLabel("Current password").fill(PASSWORD);
  await form.getByRole("button", { name: "Change e-mail" }).click();
  await expect(page.getByText("We sent a confirmation link")).toBeVisible();

  await page.goto(await linkFromEmail(member.email, /^Confirm your new Pulse Fitness e-mail address$/));
  await expect(page.getByText("also confirm the link sent to the other address")).toBeVisible();
  await page.goto(await linkFromEmail(next, /^Confirm your new Pulse Fitness e-mail address$/));
  await expect(page.getByText("Your e-mail address was changed.")).toBeVisible();
  await page.context().clearCookies();
  await login(page, next);
});

test("deleting the account cancels billing first", async ({ page, account, sql }) => {
  const member = await account({ plan: "monthly" });
  const [row] = await sql`SELECT stripe_subscription_id AS id FROM public.subscriptions WHERE user_id = ${member.id}`;
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const form = page.locator("form", { has: page.getByRole("button", { name: "Delete my account permanently" }) });
  await form.getByLabel("Current password").fill(PASSWORD);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Delete my account permanently" }).click();
  await expect(page.getByText("Your account was deleted")).toBeVisible();
  expect((await fakeStripe("GET", `/v1/subscriptions/${row!.id}`)).status).toBe("canceled");
  expect(await sql`SELECT 1 FROM auth.users WHERE id = ${member.id}`).toHaveLength(0);
});

test("a login link cannot send the member to another site", async ({ page, account }) => {
  const member = await account();
  await page.goto(`/login?next=${encodeURIComponent("/\\evil.example")}`);
  await page.getByLabel("E-mail").fill(member.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("http://localhost:3000/dashboard");
});

test("the theme choice survives a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/pricing");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: /theme/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
