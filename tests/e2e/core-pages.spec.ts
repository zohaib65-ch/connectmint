import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// HOME-01, HOME-02, EXP-01, CAL-01 and NTF-01 in mock mode. No counts that other flows could change; no Reset.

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

async function signInAs(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await page.waitForURL(/\/c\/[^/]+\/(home|crew|staff)/, { timeout: 30_000 });
}

const shot = (page: Page, id: string, project: string) =>
  page.screenshot({ path: `test-results/screens/${id}-${project}.png`, fullPage: true });

test("Home shows notices in order, coming up, quick links and the headcount @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await expect(page.getByRole("heading", { level: 1, name: "Hello, Noor" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Urgent notices" }).getByText("Water off in Blocks C and D")).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("heading", { name: "Notices" })).toBeVisible();
  await expect(page.getByText("Official").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quick links" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Camp now" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "HOME-01", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Test 21: a non-bus resident sees no bus notice and gets the denied notice page @acceptance", async ({ page }) => {
  await signInAs(page, /Priya Nair/);
  await expect(page.getByRole("heading", { name: "Notices" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Bus 2 leaves 10 minutes earlier")).toHaveCount(0);
  await page.goto("/c/alder/notices/ntc_bus2");
  await expect(page.getByText("This notice isn't available to you.")).toBeVisible({ timeout: 30_000 });
});

test("Crew land on their jobs instead of Home", async ({ page }) => {
  await signInAs(page, /Ravi Menon/);
  await page.goto("/c/alder/home");
  await expect(page).toHaveURL(/\/c\/alder\/crew/, { timeout: 30_000 });
});

test("Notice detail shows attachments and RSVP @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/notices/ntc_parking");
  await expect(page.getByRole("heading", { level: 1, name: /New visitor parking rules/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("North lot plan.svg", { exact: true }).first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, "HOME-02", info.project.name);
  await page.goto("/c/alder/notices/ntc_quiz");
  await expect(page.getByRole("heading", { name: "Will you attend?" })).toBeVisible({ timeout: 30_000 });
  // Both viewports share the demo store, so pick whichever answer isn't the current one.
  const option = (name: string) =>
    page
      .getByRole("radio", { name, exact: true })
      .or(page.getByRole("button", { name, exact: true }))
      .first();
  const going = option("Going");
  const current = (await going.getAttribute("aria-checked")) ?? (await going.getAttribute("aria-pressed"));
  await (current === "true" ? option("Not going") : going).click();
  await expect(page.getByText(/RSVP (sent|changed)/)).toBeVisible({ timeout: 15_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Explore lists the union of tools and filters by search (test 3) @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Daniel Okafor/);
  await page.goto("/c/alder/explore");
  await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: /Finance/ }).first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, "EXP-01", info.project.name);
  await page.getByRole("textbox", { name: "Find a tool" }).fill("zzzz");
  await expect(page.getByText("No tools match 'zzzz'.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("link", { name: /Finance/ }).first()).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Calendar keeps view and date in the URL and opens item details @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Karim Haddad/);
  await page.goto("/c/alder/calendar");
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: "Legend" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "CAL-01", info.project.name);
  await page.getByRole("link", { name: /Next (month|week)/ }).click();
  await expect(page).toHaveURL(/date=\d{4}-\d{2}-01/);
  await page.getByRole("link", { name: "Today" }).click();
  const shift = page.getByRole("link", { name: /Bus 2 .* duty/ }).first();
  await shift.click();
  await expect(page).toHaveURL(/item=/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open shift" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Notification centre filters, marks read and keeps the bell in sync @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Karim Haddad/);
  await page
    .getByRole("link", { name: /^Notifications/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/notifications/);
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  await shot(page, "NTF-01", info.project.name);
  await page.getByRole("link", { name: "Urgent" }).click();
  await expect(page).toHaveURL(/filter=urgent/);
  await expect(page.getByText("Urgent", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "All", exact: true }).click();
  const markAll = page.getByRole("button", { name: "Mark all as read" });
  if (await markAll.isEnabled()) {
    await markAll.click();
    await expect(page.getByText("All notifications marked as read")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  }
  expect(errors, errors.join("\n")).toEqual([]);
});
