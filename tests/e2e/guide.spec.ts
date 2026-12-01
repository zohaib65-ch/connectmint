import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Camp Guide (GDE-01, GDE-02) and camp emergency contacts in mock mode. Read-only: no Reset, no count assertions
// on data other flows can change.

test.describe.configure({ timeout: 180_000 });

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

test("GDE-01 lists, filters and searches the guide with the query in the URL @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/, "alder");
  await page.goto("/c/alder/guide");
  await expect(page.getByRole("heading", { level: 1, name: "Camp Guide" })).toBeVisible({ timeout: 30_000 });
  const list = page.getByRole("list", { name: "Guide articles" });
  await expect(list.getByRole("link", { name: /Quiet hours/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /Crew access/ })).toHaveCount(0);
  await expect(page.getByText("Version of 14 February 2026").filter({ visible: true }).first()).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/GDE-01-${info.project.name}.png`, fullPage: true });

  const search = page.getByRole("searchbox", { name: "Search the guide" });
  // Retry until the client island has hydrated and the debounced term reaches the URL.
  await expect(async () => {
    await search.fill("");
    await search.fill("pool");
    await expect(page).toHaveURL(/[?&]q=pool/, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByText(/results? for 'pool'/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Search results" }).getByRole("link").first()).toContainText("Pool rules");

  await page.getByRole("searchbox", { name: "Search the guide" }).fill("zebra crossing");
  await expect(page.getByText("No articles match 'zebra crossing'")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).last().click();
  await expect(page).not.toHaveURL(/q=/);

  await page.goto("/c/alder/guide?category=policies");
  await expect(page.getByRole("list", { name: "Guide articles" }).getByRole("link", { name: /Privacy policy/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Guide articles" }).getByRole("link", { name: /Quiet hours/ })).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("GDE-02 policy page shows revision, effective date and related articles @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/, "alder");
  await page.goto("/c/alder/guide/code-of-conduct");
  await expect(page.getByRole("heading", { level: 1, name: "Community code of conduct" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("dd:visible").filter({ hasText: "15 November 2026" })).toBeVisible();
  await expect(page.locator("dd:visible").filter({ hasText: "1 January 2027" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Related" })).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/GDE-02-${info.project.name}.png`, fullPage: true });

  await page.goto("/c/alder/guide/faqs#faq-deliveries");
  await expect(page.getByText(/Couriers leave parcels/)).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("GDE-02 denies other audiences, drafts and other camps @acceptance", async ({ page }) => {
  await signIn(page, /Noor Haddad/, "alder");
  await page.goto("/c/alder/guide/crew-access-and-tool-store");
  await expect(page.getByText("This page is for a different group of members.", { exact: false })).toBeVisible({ timeout: 30_000 });
  await page.goto("/c/alder/guide/ramadan-hours-2027");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await page.goto("/c/birch/guide/welcome-and-arrival");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
});

test("emergency contacts come from the camp, with a neutral fallback", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/, "alder");
  await page.goto("/c/alder/guide/emergency-contacts");
  const call = page.getByRole("link", { name: "Call +971 4 555 0142" });
  await expect(call).toBeVisible({ timeout: 30_000 });
  await expect(call).toHaveAttribute("href", "tel:+97145550142");
  const box = await call.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/GDE-02-contacts-${info.project.name}.png`, fullPage: true });

  await page.context().clearCookies();
  await signIn(page, /Ama Osei/, "birch");
  await page.goto("/c/birch/guide/emergency-contacts");
  await expect(
    page.getByText("Contact your local emergency services and the camp's security office.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});
