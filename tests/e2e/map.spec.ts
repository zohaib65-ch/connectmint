import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// MAP-01 camp map viewer and ADM-09 camp map admin. Acceptance test 38: map access and tenant isolation.
// Both viewports share one demo store, so nothing here depends on which map version is currently published.

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(
    blocking,
    JSON.stringify(
      blocking.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      null,
      2,
    ),
  ).toEqual([]);
}

function trackConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function signIn(page: Page, name: RegExp, camp: string) {
  await expect(async () => {
    await page.goto("/login");
    await page.getByRole("button", { name }).click();
    await expect(page).toHaveURL(new RegExp(`/c/${camp}/home$`), { timeout: 30_000 });
  }).toPass({ timeout: 90_000 });
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

test("MAP-01 resident sees only the published map of their own camp @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/, "alder");
  await page.goto("/c/alder/map");
  await expect(page.getByRole("heading", { level: 1, name: "Camp map" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/^Version of \d{1,2} \w+ \d{4}$/).filter({ visible: true })).toBeVisible();
  const surface = page.getByRole("img", { name: /Camp map, version of/ }).first();
  await expect(surface).toBeVisible({ timeout: 30_000 });
  // Residents never get a draft: the Gate 2 draft preview is never loaded.
  await expect(page.locator('img[src*="gate-2"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Manage map" })).toHaveCount(0);
  await page.getByRole("button", { name: "Zoom in" }).first().click();
  await expect(page.getByRole("button", { name: "Reset zoom" }).first()).toBeEnabled();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/MAP-01-${info.project.name}.png` });

  // Test 38: another camp's map is denied without revealing it.
  await page.goto("/c/birch/map");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('img[src*="birch"]')).toHaveCount(0);

  // Non-admins can't open ADM-09.
  await page.goto("/c/alder/admin/map");
  await expect(page.getByText("Only camp admins can manage the camp map.").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Upload new version" })).toHaveCount(0);
  await expectAccessible(page);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("MAP-01 PDF map shows the backend preview, pages and Open PDF @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Eleanor Whitfield/, "birch");
  await page.goto("/c/birch/map");
  await expect(page.getByRole("heading", { level: 1, name: "Camp map" })).toBeVisible({ timeout: 30_000 });
  const pdf = page.getByRole("link", { name: "Open PDF" });
  await expect(pdf).toHaveAttribute("href", /\.pdf$/);
  await expect(pdf).toHaveAttribute("target", "_blank");
  await expect(page.getByText("Page 1 of 2")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("iframe, embed, object")).toHaveCount(0);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator('img[src*="birch-page-2"]')).toHaveCount(1, { timeout: 30_000 });
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/MAP-01-pdf-${info.project.name}.png` });

  await page.goto("/c/alder/map");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("ADM-09 admin uploads, previews and publishes with the sensitive details confirmation @acceptance", async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors = trackConsole(page);
  await signIn(page, /Aiko Tanaka/, "alder");
  await page.goto("/c/alder/admin/map");
  await expect(page.getByRole("heading", { level: 1, name: "Camp map" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Current map" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Versions" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open as residents see it" })).toHaveAttribute("href", "/c/alder/map");
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/ADM-09-${info.project.name}.png`, fullPage: true });

  // Upload a new version.
  const label = `Spring 2027 ${info.project.name} ${Date.now().toString(36)}`;
  await page.getByRole("button", { name: "Upload new version" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Upload new version" });
  await expect(dialog).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Map file/ }).click();
  await (await chooser).setFiles({ name: "spring-2027.png", mimeType: "image/png", buffer: PNG });
  await expect(dialog.getByText("spring-2027.png")).toBeVisible();
  await dialog.getByLabel("Version label").fill(label);
  await expectAccessible(page);
  await expect(dialog.getByRole("button", { name: "Upload version" })).toBeEnabled({ timeout: 30_000 });
  await dialog.getByRole("button", { name: "Upload version" }).click();
  await expect(page.getByText("Map version uploaded").first()).toBeVisible({ timeout: 30_000 });

  // Processing becomes Draft through polling, then preview it.
  const row = page.getByRole("button", { name: `Preview ${label}` });
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(async () => {
    await row.click();
    const preview = page.getByRole("dialog", { name: label });
    await expect(preview.getByRole("button", { name: "Publish this version" })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });

  const preview = page.getByRole("dialog", { name: label });
  await preview.getByRole("button", { name: "Publish this version" }).click();
  const publish = page.getByRole("dialog", { name: "Publish this version" });
  await expect(publish).toBeVisible();
  const confirm = publish.getByRole("button", { name: "Publish map" });
  await expect(confirm).toBeDisabled();
  await publish.getByRole("checkbox").click();
  await expect(confirm).toBeEnabled();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/ADM-09-publish-${info.project.name}.png` });
  await confirm.click();
  await expect(page.getByText("Map published").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(label, { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});
