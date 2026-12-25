import { readFileSync } from "node:fs";
import { expect, linkFromEmail, newEmail, PASSWORD, test, type Fixtures } from "./helpers";
import type { Page } from "@playwright/test";

const languageOf = async (sql: Fixtures["sql"], email: string) =>
  (await sql`SELECT u.locale, a.raw_user_meta_data ->> 'locale' AS auth FROM public.users u JOIN auth.users a USING (id) WHERE a.email = ${email}`)[0];

async function loginInTurkish(page: Page, email: string) {
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Giriş yap" }).click();
}

test("English is the default and the switch keeps page and filters", async ({ page }) => {
  await page.goto("/pricing?from=test");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("₺999.00", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Türkçe" }).click();
  await page.waitForURL("**/tr/pricing?from=test");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByRole("heading", { name: "Sana uygun paketi seç" })).toBeVisible();
  await expect(page.getByText("₺999,00", { exact: true })).toBeVisible();
  // Links stay in the language.
  await page.getByRole("link", { name: "Üye paneli" }).first().click();
  await page.waitForURL("**/tr/login?next=*");
  await page.getByRole("link", { name: "English" }).click();
  await page.waitForURL("**/login?next=*");
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
});

test("the switch shows both languages, marks the current one and fits narrow phones", async ({ page, account }) => {
  const check = async (path: string, group: string, current: string, other: string) => {
    await page.goto(path);
    const control = page.getByRole("group", { name: group });
    await expect(control.locator('[aria-current="true"]')).toHaveText(current);
    await expect(control.getByRole("link")).toHaveCount(1);
    await expect(control.getByRole("link", { name: other, exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const where = `${path} at ${page.viewportSize()!.width}px`;
    expect(overflow, where).toBeLessThanOrEqual(0);
    // The menu neither touches the logo nor runs into the padding of the header.
    const room = await control.evaluate((el) => {
      const menu = el.parentElement!;
      const row = menu.parentElement!;
      const box = menu.getBoundingClientRect();
      const end = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
      return { left: box.left - menu.previousElementSibling!.getBoundingClientRect().right, right: end - box.right };
    });
    expect(room.left, `${where}: space after the logo`).toBeGreaterThanOrEqual(4);
    expect(room.right, `${where}: space at the end`).toBeGreaterThanOrEqual(-0.5);
  };
  const admin = await account({ role: "admin" });
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");
  for (const width of [320, 360, 375, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    for (const path of ["/pricing", "/legal/privacy", "/dashboard", "/dashboard/profile", "/admin/gates"]) {
      await check(path, "Language", "en English", "tr Türkçe");
      await check(`/tr${path}`, "Dil", "tr Türkçe", "en English");
    }
  }
});

test("each page has one address per language", async ({ page, request }) => {
  const prefixed = await request.get("/en/pricing?x=1", { maxRedirects: 0 });
  expect(prefixed.status()).toBe(307);
  expect(new URL(prefixed.headers().location!, "http://localhost:3000").pathname).toBe("/pricing");

  const response = await page.goto("/tr/boyle-bir-sayfa-yok");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();

  await page.goto("/tr/legal/privacy");
  await expect(page.getByText("Demo metin: hukuki geçerliliği yoktur")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/tr\/legal\/privacy$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /[^r]\/legal\/privacy$/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/tr/pricing</loc>");
});

test("sign-up, e-mail and payment stay in Turkish", async ({ page, sql }) => {
  const email = newEmail();
  await page.goto("/tr/signup");
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await page.getByLabel("Ad", { exact: true }).fill("Eda");
  await page.getByLabel("Soyad").fill("Yeni");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await expect(page.getByText("Kaydın alındı.")).toBeVisible();
  expect(await languageOf(sql, email)).toEqual({ locale: "tr", auth: "tr" });

  await page.goto(await linkFromEmail(email, /^Pulse Fitness hesabını doğrula$/));
  await page.waitForURL("**/tr/dashboard");
  await page.getByRole("link", { name: "Paketleri incele" }).click();
  await page.getByRole("button", { name: "Hemen başla" }).first().click();
  await page.getByRole("button", { name: "Ödemeyi onayla" }).click();
  await page.waitForURL("**/tr/dashboard?success=true");
  await expect(page.getByText("Aramıza hoş geldin!")).toBeVisible();
  await expect(page.getByText("Pulse Aylık")).toBeVisible();

  await sql`DELETE FROM auth.users WHERE email = ${email}`;
});

test("switching while signed in changes the language of later e-mails", async ({ page, account, sql }) => {
  const member = await account();
  await page.goto("/tr/dashboard");
  await page.waitForURL("**/tr/login?next=*");
  await loginInTurkish(page, member.email);
  await page.waitForURL("**/tr/dashboard");
  expect(await languageOf(sql, member.email)).toEqual({ locale: "en", auth: "en" });

  await page.getByRole("link", { name: "English" }).click();
  await page.waitForURL("http://localhost:3000/dashboard");
  await page.getByRole("link", { name: "Türkçe" }).click();
  await page.waitForURL("**/tr/dashboard");
  await expect.poll(() => languageOf(sql, member.email)).toEqual({ locale: "tr", auth: "tr" });

  await page.getByRole("button", { name: "Çıkış" }).click();
  await page.waitForURL("**/tr/login");
  await page.goto("/tr/forgot-password");
  await page.getByLabel("E-posta").fill(member.email);
  await page.getByRole("button", { name: "Sıfırlama bağlantısı gönder" }).click();
  await page.goto(await linkFromEmail(member.email, /^Pulse Fitness şifre sıfırlama$/));
  await page.waitForURL("**/tr/reset-password");
});

test("action messages and the export are in the language of the page", async ({ page, account }) => {
  const admin = await account({ role: "admin" });
  await page.goto("/tr/login?next=/tr/dashboard/profile");
  await loginInTurkish(page, admin.email);
  await page.waitForURL("**/tr/dashboard/profile");
  await page.getByLabel("Telefon").fill("123");
  await page.getByRole("button", { name: "Değişiklikleri kaydet" }).click();
  await expect(page.getByText("Geçerli bir telefon numarası gir")).toBeVisible();

  await page.goto(`/tr/admin?q=${admin.email}`);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV indir" }).click();
  expect((await download).suggestedFilename()).toBe("uyeler.csv");
  expect(readFileSync(await (await download).path(), "utf8")).toContain("Ad;Soyad;E-posta;Telefon");
});
