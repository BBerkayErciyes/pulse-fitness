import { readFileSync } from "node:fs";
import { expect, login, openDialog, scan, showQr, test } from "./helpers";

test("members cannot open the admin panel or its exports", async ({ page, account }) => {
  const member = await account();
  await login(page, member.email);
  await page.goto("/admin");
  await page.waitForURL("**/dashboard");
  const res = await page.request.get("/admin/export/members", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
});

test("staff can record an entry but see no finance, export or cancellation", async ({ page, account }) => {
  const [staff, member] = [await account({ role: "staff" }), await account({ plan: "monthly" })];
  await login(page, staff.email);
  await page.goto(`/admin?q=${member.email}`);
  await expect(page.getByRole("link", { name: "CSV indir" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "İptal" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Turnikeler" })).toHaveCount(0);
  expect((await page.request.get("/admin/export/members")).status()).toBe(403);

  await openDialog(page, page.getByRole("button", { name: "Geçiş", exact: true }));
  await page.getByLabel(/Not/).fill("telefonunu unuttu");
  await page.getByRole("button", { name: "Girişi kaydet" }).click();
  await expect(page.getByText("için manuel geçiş kaydedildi")).toBeVisible();
  await page.goto(`/admin/access-logs?member=${member.id}`);
  await expect(page.getByText("telefonunu unuttu")).toBeVisible();

  await page.goto("/admin/gates");
  await page.waitForURL("**/admin");
});

test("an admin finds a member, freezes, unfreezes and cancels", async ({ page, account }) => {
  const [admin, member] = [await account({ role: "admin" }), await account({ plan: "monthly" })];
  await login(page, admin.email);
  await page.goto(`/admin?q=${member.email}`);
  await page.getByRole("link", { name: member.name }).click();
  await page.waitForURL("**/admin/members/*");
  // Next keeps the previous page in the DOM, hidden.
  const main = page.locator("section, dl").filter({ visible: true });

  const freeze = await openDialog(page, page.getByRole("button", { name: "Dondur" }));
  await freeze.getByLabel("Süre (gün)").fill("12");
  await freeze.getByRole("button", { name: "Dondur" }).click();
  await expect(main.getByText("Donduruldu", { exact: true })).toBeVisible();
  await expect(main.getByText("18 gün", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Çöz" }).click();
  await expect(main.getByText("Aktif", { exact: true })).toBeVisible();

  const cancel = await openDialog(page, page.getByRole("button", { name: "İptal" }));
  await cancel.getByLabel(/Hemen iptal et/).check();
  await cancel.getByRole("button", { name: "Hemen iptal et" }).click();
  await expect(main.getByText("İptal Edildi")).toBeVisible();
});

test("the export contains the filtered member", async ({ page, account }) => {
  const [admin, member] = [await account({ role: "admin" }), await account({ plan: "monthly" })];
  await login(page, admin.email);
  await page.goto(`/admin?q=${member.email}`);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV indir" }).click();
  const lines = readFileSync(await (await download).path(), "utf8").trim().split("\r\n");
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(member.email);
});

test("a new gate key works until it is revoked", async ({ page, browser, request, account, sql }) => {
  const [admin, member] = [await account({ role: "admin" }), await account({ plan: "monthly" })];
  const name = `E2E ${Date.now()}`;
  await login(page, admin.email);
  await page.goto("/admin/gates");
  await page.getByLabel("Yeni turnike adı").fill(name);
  await page.getByRole("button", { name: "Anahtar oluştur" }).click();
  const key = await page.locator("code").innerText();

  const phone = await (await browser.newContext()).newPage();
  await login(phone, member.email);
  const token = await showQr(phone);
  const verify = () => request.post("/api/gate/verify", { headers: { "x-gate-key": key }, data: { token } });
  expect(await (await verify()).json()).toMatchObject({ action: "open" });

  const revoke = await openDialog(page, page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "İptal et" }));
  await revoke.getByRole("button", { name: "İptal et" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: name }).getByText("iptal edildi")).toBeVisible();
  expect((await verify()).status()).toBe(401);
  // The shared key still works; the code itself has been used.
  expect(await scan(request, token)).toMatchObject({ reason: "token_already_used" });
  await sql`DELETE FROM public.gate_devices WHERE name = ${name}`;
});
