// Opens every page of the running demo at desktop and mobile width, in both
// themes. Reports horizontal overflow, console errors and failed requests, and
// writes one picture per page.
//   npm run demo -- --production      (in another terminal)
//   npm run screenshots               pictures for the README -> docs/screenshots
//   npm run screenshots -- --all DIR  every page, size and theme
import { mkdirSync } from "node:fs";
import { chromium, devices } from "@playwright/test";
import { connectLocal } from "../lib/local.mjs";

const all = process.argv.indexOf("--all");
const OUT = all > 0 ? process.argv[all + 1] : "docs/screenshots";
const BASE = process.env.APP_URL;
const PASSWORD = "demo-pulse-2026";
mkdirSync(OUT, { recursive: true });

const sql = connectLocal({ max: 1 });
const [ada] = await sql`SELECT id FROM auth.users WHERE email = 'uye@demo.example.com'`;
const [buse] = await sql`SELECT id FROM auth.users WHERE email = 'donuk@demo.example.com'`;
await sql.end();
if (!ada || !buse) throw new Error("No demo data. Start the demo first.");

/** name, path, options: docs = part of the README set as [size, theme]; act = steps before the picture */
const PAGES = {
  guest: [
    ["landing", "/", { docs: [["desktop", "light"], ["mobile", "light"]] }],
    ["pricing", "/pricing", { docs: [["desktop", "light"]] }],
    ["login", "/login"],
    ["signup", "/signup"],
    ["forgot-password", "/forgot-password"],
    ["legal-sales", "/legal/mesafeli-satis"],
    ["legal-privacy", "/legal/kvkk"],
    ["legal-health", "/legal/saglik-beyani"],
    ["not-found", "/yok-boyle-bir-sayfa", { status: 404 }],
    ["simulator", "/simulator", { docs: [["desktop", "light"]], act: simulate }],
  ],
  uye: [
    ["dashboard", "/dashboard"],
    ["dashboard-qr", "/dashboard", { docs: [["mobile", "light"], ["mobile", "dark"]], act: qr }],
    ["profile", "/dashboard/profile"],
    ["invoices", "/dashboard/invoices"],
    ["consents", "/dashboard/consents"],
  ],
  donuk: [["dashboard-frozen", "/dashboard", { docs: [["mobile", "light"]] }]],
  geciken: [["dashboard-past-due", "/dashboard"]],
  eski: [["dashboard-canceled", "/dashboard"]],
  yeni: [["dashboard-new", "/dashboard"]],
  personel: [["staff-members", "/admin"], ["staff-member", `/admin/members/${ada.id}`]],
  admin: [
    ["admin-members", "/admin", { docs: [["desktop", "light"], ["desktop", "dark"]] }],
    ["admin-member", `/admin/members/${ada.id}`],
    ["admin-member-frozen", `/admin/members/${buse.id}`, { docs: [["desktop", "light"]] }],
    ["admin-access-logs", "/admin/access-logs"],
    ["admin-gates", "/admin/gates"],
    ["admin-events", "/admin/events"],
  ],
};
const SIZES = { desktop: { viewport: { width: 1280, height: 860 } }, mobile: { ...devices["Pixel 7"], viewport: { width: 375, height: 780 } } };

async function qr(page) {
  await page.getByRole("button", { name: "QR Üret" }).click();
  await page.getByLabel("Giriş QR kodu").waitFor();
}
async function simulate(page) {
  await page.getByRole("button", { name: "5 dakika bekle" }).click();
  await page.getByText("geriye alındı").waitFor();
  await page.getByRole("button", { name: /QR üret/ }).click();
  await page.getByRole("button", { name: "Okut" }).click();
  await page.getByText(/Kapı (açıldı|kapalı)/).waitFor();
}

const problems = [];
let pictures = 0;
const browser = await chromium.launch();

async function visit(user, size, theme) {
  const wanted = PAGES[user].filter(([, , o]) => all > 0 || o?.docs?.some(([s, t]) => s === size && t === theme));
  if (wanted.length === 0) return;
  const context = await browser.newContext({ ...SIZES[size], colorScheme: theme, locale: "tr-TR", timezoneId: "Europe/Istanbul", baseURL: BASE });
  const page = await context.newPage();
  if (user !== "guest") {
    await page.goto("/login");
    await page.getByLabel("E-posta").fill(`${user}@demo.example.com`);
    await page.getByLabel("Şifre", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/dashboard");
  }
  let where = "";
  const report = (text) => problems.push(`${where}: ${text}`);
  page.on("console", (m) => m.type() === "error" && where && report(`console: ${m.text().slice(0, 300)}`));
  page.on("pageerror", (e) => report(`page error: ${e.message.slice(0, 300)}`));
  for (const [name, path, options = {}] of wanted) {
    where = "";
    const label = `${name}-${size}-${theme}`;
    const response = await page.goto(path, { waitUntil: "networkidle" });
    where = label;
    if (response.status() !== (options.status ?? 200)) report(`status ${response.status()}`);
    try {
      await options.act?.(page);
    } catch (err) {
      report(`steps failed: ${err.message.split("\n")[0]}`);
    }
    const wide = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= width) return null;
      const el = [...document.querySelectorAll("body *")].find((e) => e.getBoundingClientRect().right > width + 1);
      return `${document.documentElement.scrollWidth} > ${width}, first: ${el?.outerHTML.slice(0, 160)}`;
    });
    if (wide) report(`overflow ${wide}`);
    await page.screenshot({ path: `${OUT}/${label}.png`, fullPage: all > 0, animations: "disabled" });
    pictures++;
  }
  await context.close();
}

const jobs = Object.keys(PAGES).flatMap((u) => ["desktop", "mobile"].flatMap((s) => ["light", "dark"].map((t) => [u, s, t])));
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await visit(...job);
  }),
);
await browser.close();
console.log(`${pictures} pictures in ${OUT}, ${problems.length} problems`);
for (const p of problems) console.log("-", p);
process.exit(problems.length > 0 ? 1 : 0);
