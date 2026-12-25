import { expect, test } from "./helpers";

test("the landing page leads to the plans", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "See the plans" }).click();
  await page.waitForURL("**/pricing");
  await expect(page.getByText("/ year")).toBeVisible();
});

test("an unknown address answers 404", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("the legal texts are marked as demo", async ({ page }) => {
  for (const id of ["distance-sales", "privacy", "health-declaration"]) {
    await page.goto(`/legal/${id}`);
    await expect(page.getByText("Demo text: it has no legal force")).toBeVisible();
  }
});

test("the simulator shows the gate rules", async ({ page }) => {
  await page.goto("/simulator");
  const gate = page.getByRole("region", { name: "3. Scan at the turnstile" });
  const issue = page.getByRole("button", { name: /Create( new)? QR code/ });
  const scan = page.getByRole("button", { name: /^Scan/ });

  // Earlier runs may have left an entry within the last five minutes.
  await page.getByRole("button", { name: "Wait 5 minutes" }).click();
  await expect(page.getByText("moved back by 5 minutes")).toBeVisible();
  await issue.click();
  await scan.click();
  await expect(gate.getByText("Gate opened")).toBeVisible();
  await scan.click();
  await expect(gate.getByText("This QR code was already used.")).toBeVisible();
  await issue.click();
  await scan.click();
  await expect(gate.getByText("You entered a moment ago.")).toBeVisible();

  for (const [member, text] of [
    ["Buse", "Your membership is frozen."],
    ["Overdue member", "Your payment failed."],
    ["Pelin", "No active membership found."],
  ]) {
    await page.getByRole("radio", { name: member }).check();
    await issue.click();
    await scan.click();
    await expect(gate.getByText(text!)).toBeVisible();
  }
});
