import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Smoke test on real pages in mock mode: login, sign in as a test account, Home, a section route,
// and tenant isolation. Every page runs axe and fails on console errors. Screenshots go to test-results/screens.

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

async function signInAsResident(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Noor Haddad/ }).click();
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
}

test("sign in as a resident and land on Home @smoke", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in as" })).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/login-${info.project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: /Noor Haddad/ }).click();
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Hello, Noor" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText("Demo data", { exact: true }).first()).toBeVisible();

  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link")).toHaveCount(5);
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/home-${info.project.name}.png` });
  await page.screenshot({ path: `test-results/screens/home-${info.project.name}-full.png`, fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("sections are real routes and other camps are denied @smoke", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAsResident(page);

  await page.goto("/c/alder/calendar");
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible({ timeout: 30_000 });
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/calendar-${info.project.name}.png` });

  // Tests 1 and 15: a guessed camp shows the same neutral denial as a camp that doesn't exist.
  await page.goto("/c/birch/home");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await page.goto("/c/no-such-camp/home");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);

  // Role gate: a resident without finance rights gets PermissionDenied on a guessed section URL.
  await page.goto("/c/alder/finance");
  await expect(page.getByText("You can't open this page")).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});
