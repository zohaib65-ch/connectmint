import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// SET-01..05 and ONB-01..04 on real pages in mock mode. Read-mostly: nothing here publishes Alder Grove or changes
// state another flow asserts on, and Reset is never called. Screenshots go to test-results/screens.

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
  await expect(page).toHaveURL(/\/c\/[a-z-]+\/home$/, { timeout: 30_000 });
}

const shot = (page: Page, id: string, project: string) =>
  page.screenshot({ path: `test-results/screens/${id}-${project}.png`, fullPage: true });

test("SET-01 denies a user who already belongs to a camp @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Aiko Tanaka/);
  await page.goto("/setup/organization");
  await expect(page.getByText(/You already belong to a community/)).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  await shot(page, "SET-01", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("SET-02..05 walk-through for a camp admin @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Aiko Tanaka/);

  await page.goto("/c/alder/setup/brand");
  await expect(page.getByRole("heading", { level: 1, name: "Brand and profile" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Contact email").fill("not-an-email");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("Enter an email address like office@example.com.")).toBeVisible();
  await page.getByLabel("Brand colour").fill("#A8E6CF");
  await expect(page.getByText(/We darkened your colour/)).toBeVisible();
  await expectAccessible(page);
  await shot(page, "SET-02", info.project.name);

  await page.goto("/c/alder/setup/structure?tab=committees");
  await expect(page.getByRole("heading", { level: 1, name: "Camp structure" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Welcome Wagon").first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, "SET-03", info.project.name);

  await page.goto("/c/alder/setup/invite?tab=links");
  await expect(page.getByRole("heading", { level: 1, name: "Invite residents" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Invitations and codes wait until you publish.", { exact: false })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "SET-04", info.project.name);

  await page.goto("/c/alder/setup/publish");
  await expect(page.getByRole("heading", { level: 1, name: "Publish" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Required" })).toBeVisible();
  await page.getByRole("button", { name: "Publish portal" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Publish Alder Grove?");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expectAccessible(page);
  await shot(page, "SET-05", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("setup is admin only", async ({ page }) => {
  await signInAs(page, /Priya Nair/);
  await page.goto("/c/alder/setup/brand");
  await expect(page.getByText("Only camp admins can set up this community.")).toBeVisible({ timeout: 30_000 });
});

test("ONB-01..04 for a resident on first sign-in @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);

  await page.goto("/c/alder/welcome/household");
  await expect(page.getByText("Welcome to Alder Grove, Noor")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Noor Haddad")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Children" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "ONB-01", info.project.name);

  await page.goto("/c/alder/welcome/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Your children", { exact: true })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "ONB-02", info.project.name);

  await page.goto("/c/alder/welcome/interests");
  await expect(page.getByRole("heading", { level: 1, name: "Interests" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/selected/)).toBeVisible();
  await expectAccessible(page);
  await shot(page, "ONB-03", info.project.name);

  await page.goto("/c/alder/welcome/checklist");
  await expect(page.getByText(/of 8 done/)).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  await shot(page, "ONB-04", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("first sign-in sends a new resident into the welcome steps until they finish (rule 19) @acceptance", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/login");
  await page.getByRole("button", { name: /Yusuf Rahman/ }).click();
  await expect(page).toHaveURL(/\/c\/alder\/welcome\/(household|privacy)$/, { timeout: 30_000 });
  // Any camp page sends them back while a required step is open.
  await page.goto("/c/alder/calendar");
  await expect(page).toHaveURL(/\/c\/alder\/welcome\/(household|privacy)$/, { timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("onboarding sends staff without a household to Home", async ({ page }) => {
  await signInAs(page, /Ravi Menon/);
  await page.goto("/c/alder/welcome/household");
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
});
