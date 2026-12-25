import { expect, linkFromEmail, login, newEmail, openDialog, PASSWORD, scan, showQr, test } from "./helpers";

test("sign up, confirm, buy a membership and enter once", async ({ page, request, sql }) => {
  const email = newEmail();
  await page.goto("/signup");
  await page.getByLabel("Ad", { exact: true }).fill("Eda");
  await page.getByLabel("Soyad").fill("Yeni");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: /Kayıt ol|Hesap oluştur|Üye ol/ }).click();
  await expect(page.getByText("Kaydın alındı.")).toBeVisible();

  await page.goto(await linkFromEmail(email, /doğrula/));
  await page.waitForURL("**/dashboard");
  await page.getByRole("link", { name: "Paketleri İncele" }).click();
  await page.getByRole("button", { name: "Hemen Başla" }).first().click();
  await page.getByRole("button", { name: "Ödemeyi onayla" }).click();
  await page.waitForURL("**/dashboard?success=true");
  await expect(page.getByText("Aramıza hoş geldin!")).toBeVisible();

  const token = await showQr(page);
  expect(await scan(request, token)).toMatchObject({ action: "open" });
  expect(await scan(request, token)).toMatchObject({ action: "deny", reason: "token_already_used" });
  await page.reload();
  await expect(page.getByText("Giriş yapıldı", { exact: true })).toBeVisible();

  await sql`DELETE FROM public.access_logs WHERE user_id = (SELECT id FROM auth.users WHERE email = ${email})`;
  await sql`DELETE FROM auth.users WHERE email = ${email}`;
});

test("an abandoned payment changes nothing", async ({ page, account }) => {
  const member = await account();
  await login(page, member.email);
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Hemen Başla" }).last().click();
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(page.getByText("kartından ücret alınmadı")).toBeVisible();
  await expect(page.getByText("Henüz bir üyelik paketin yok.")).toBeVisible();
});

test("missing consents are asked for before buying, then the member returns to the plans", async ({ page, account }) => {
  const member = await account({ consents: false });
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(member.email);
  await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard/consents");
  await page.goto("/pricing");
  await page.getByRole("button", { name: "Hemen Başla" }).first().click();
  await page.waitForURL("**/dashboard/consents?next=/pricing");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Onayla ve devam et" }).click();
  await page.waitForURL("**/pricing");
});

test("freeze closes the gate and unfreeze opens it again", async ({ page, request, account }) => {
  const member = await account({ plan: "yearly" });
  await login(page, member.email);
  const token = await showQr(page);

  const dialog = await openDialog(page, page.getByRole("button", { name: "Üyeliği dondur" }));
  await dialog.getByRole("slider").fill("10");
  await expect(dialog.getByText("10 gün", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Dondur" }).click();
  await expect(page.getByText("Donduruldu", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "QR Üret" })).toBeHidden();
  // The code was issued before the freeze and is still fresh.
  expect(await scan(request, token)).toMatchObject({ action: "deny", reason: "subscription_frozen" });

  await page.getByRole("button", { name: "Dondurmayı kaldır" }).click();
  await expect(page.getByText("Aktif", { exact: true })).toBeVisible();
  expect(await scan(request, await showQr(page))).toMatchObject({ action: "open" });
});

test("the monthly plan has no self-service freeze", async ({ page, account }) => {
  const member = await account({ plan: "monthly" });
  await login(page, member.email);
  await expect(page.getByText("Aktif", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Üyeliği dondur" })).toHaveCount(0);
});

test("a cancellation in the portal shows up, and invoices stay available", async ({ page, account }) => {
  const member = await account({ plan: "monthly" });
  await login(page, member.email);
  await page.getByRole("button", { name: "Üyeliği Yönet" }).click();
  await page.getByRole("button", { name: "Dönem sonunda iptal et" }).click();
  await page.getByRole("link", { name: "Siteye dön" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("sona erecek ve yenilenmeyecek")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("link", { name: "Faturalarım" }).click();
  await expect(page.getByText("Ödendi")).toBeVisible();
});
