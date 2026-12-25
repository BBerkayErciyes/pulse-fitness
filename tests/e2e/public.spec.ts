import { expect, test } from "./helpers";

test("the landing page leads to the plans", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Paketleri incele" }).click();
  await page.waitForURL("**/pricing");
  await expect(page.getByText("/ yıl")).toBeVisible();
});

test("an unknown address answers 404", async ({ page }) => {
  const response = await page.goto("/yok-boyle-bir-sayfa");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
});

test("the legal texts are marked as demo", async ({ page }) => {
  for (const id of ["mesafeli-satis", "kvkk", "saglik-beyani"]) {
    await page.goto(`/legal/${id}`);
    await expect(page.getByText("Demo metin: hukuki geçerliliği yoktur")).toBeVisible();
  }
});

test("the simulator shows the gate rules", async ({ page }) => {
  await page.goto("/simulator");
  const gate = page.getByRole("region", { name: "3. Turnikede okut" });
  const issue = page.getByRole("button", { name: /QR üret/ });
  const scan = page.getByRole("button", { name: /okut/i });

  // Earlier runs may have left an entry within the last five minutes.
  await page.getByRole("button", { name: "5 dakika bekle" }).click();
  await expect(page.getByText("5 dakika geriye alındı")).toBeVisible();
  await issue.click();
  await scan.click();
  await expect(gate.getByText("Kapı açıldı")).toBeVisible();
  await scan.click();
  await expect(gate.getByText("Bu QR kod zaten kullanıldı.")).toBeVisible();
  await issue.click();
  await scan.click();
  await expect(gate.getByText("Az önce giriş yaptın.")).toBeVisible();

  for (const [member, text] of [
    ["Buse", "Üyeliğin dondurulmuş."],
    ["Gecikmiş üye", "Ödemen alınamadı."],
    ["Pelin", "Aktif üyelik bulunamadı."],
  ]) {
    await page.getByRole("radio", { name: member }).check();
    await issue.click();
    await scan.click();
    await expect(gate.getByText(text!)).toBeVisible();
  }
});
