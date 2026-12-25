import { expect, fakeStripe, linkFromEmail, login, newEmail, PASSWORD, test } from "./helpers";

test("reset a forgotten password by e-mail", async ({ page, account }) => {
  const member = await account();
  await page.goto("/forgot-password");
  await page.getByLabel("E-posta").fill(member.email);
  await page.getByRole("button", { name: /gönder/i }).click();
  await page.goto(await linkFromEmail(member.email, /sıfırlama/));
  await page.getByLabel("Yeni şifre", { exact: true }).fill("another-password-2");
  await page.getByLabel("Yeni şifre (tekrar)").fill("another-password-2");
  await page.getByRole("button", { name: "Şifreyi güncelle" }).click();
  await page.waitForURL("**/dashboard");
  await page.context().clearCookies();
  await login(page, member.email, "another-password-2");
});

test("change the password only with the current one", async ({ page, account }) => {
  const member = await account();
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const change = async (current: string) => {
    const form = page.locator("form", { has: page.getByRole("button", { name: "Şifreyi değiştir" }) });
    await form.getByLabel("Mevcut şifre").fill(current);
    await form.getByLabel("Yeni şifre", { exact: true }).fill("another-password-2");
    await form.getByLabel("Yeni şifre (tekrar)").fill("another-password-2");
    await form.getByRole("button", { name: "Şifreyi değiştir" }).click();
  };
  await change("not-my-password");
  await expect(page.getByText("Mevcut şifren yanlış.")).toBeVisible();
  await change(PASSWORD);
  await expect(page.getByText("Şifren değiştirildi.")).toBeVisible();
  await page.context().clearCookies();
  await login(page, member.email, "another-password-2");
});

test("change the e-mail address after both addresses confirm", async ({ page, account }) => {
  const member = await account();
  const next = newEmail();
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const form = page.locator("form", { has: page.getByRole("button", { name: "E-postayı değiştir" }) });
  await form.getByLabel("Yeni e-posta").fill(next);
  await form.getByLabel("Mevcut şifre").fill(PASSWORD);
  await form.getByRole("button", { name: "E-postayı değiştir" }).click();
  await expect(page.getByText("birer onay bağlantısı gönderdik")).toBeVisible();

  await page.goto(await linkFromEmail(member.email, /e-posta değişikliği/));
  await expect(page.getByText("diğer adrese gelen bağlantıyı da onayla")).toBeVisible();
  await page.goto(await linkFromEmail(next, /e-posta değişikliği/));
  await expect(page.getByText("E-posta adresin değiştirildi.")).toBeVisible();
  await page.context().clearCookies();
  await login(page, next);
});

test("deleting the account cancels billing first", async ({ page, account, sql }) => {
  const member = await account({ plan: "monthly" });
  const [row] = await sql`SELECT stripe_subscription_id AS id FROM public.subscriptions WHERE user_id = ${member.id}`;
  await login(page, member.email);
  await page.goto("/dashboard/profile");
  const form = page.locator("form", { has: page.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }) });
  await form.getByLabel("Mevcut şifre").fill(PASSWORD);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click();
  await expect(page.getByText("Hesabın silindi")).toBeVisible();
  expect((await fakeStripe("GET", `/v1/subscriptions/${row!.id}`)).status).toBe("canceled");
  expect(await sql`SELECT 1 FROM auth.users WHERE id = ${member.id}`).toHaveLength(0);
});

test("a login link cannot send the member to another site", async ({ page, account }) => {
  const member = await account();
  await page.goto(`/login?next=${encodeURIComponent("/\\evil.example")}`);
  await page.getByLabel("E-posta").fill(member.email);
  await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("http://localhost:3000/dashboard");
});

test("the theme choice survives a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/pricing");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: /tema/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
