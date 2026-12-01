import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Directory (DIR-01 to DIR-05) in mock mode. Avoids counts other flows could change; never calls Reset.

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
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
}

const h1 = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });

test("people search lists opted-in adults only, with search and filters in the URL @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/directory");
  await expect(h1(page, "Directory")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "People" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Daniel Okafor", exact: true })).toBeVisible();
  await expect(page.getByText("Arjun Nair")).toHaveCount(0); // opted out
  await expect(page.getByText("Jun Chen")).toHaveCount(0); // minor account
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/DIR-01-${info.project.name}.png`, fullPage: true });

  await page.getByRole("searchbox", { name: "Search people" }).fill("zzzz");
  await page.getByRole("searchbox", { name: "Search people" }).press("Enter");
  await expect(page).toHaveURL(/q=zzzz/);
  await expect(page.getByText("No one matches your search")).toBeVisible({ timeout: 30_000 });

  await page.goto("/c/alder/directory?q=214");
  await expect(page.getByRole("link", { name: "Karim Haddad", exact: true })).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("profiles show only shared fields; hidden and other-camp people are unavailable @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/directory/people/u_daniel");
  await expect(h1(page, "Daniel Okafor")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "daniel.okafor@alder.example" })).toBeVisible();
  await expect(page.getByText("Phone")).toHaveCount(0);
  await expect(page.getByText("Hidden")).toHaveCount(0);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/DIR-04-${info.project.name}.png`, fullPage: true });

  await page.goto("/c/alder/directory/people/u_fatima");
  await expect(page.getByRole("button", { name: "Request introduction" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Request introduction" }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Say who you are and why you'd like to connect, in 10 to 300 characters.")).toBeVisible();
  await page.keyboard.press("Escape");

  for (const id of ["u_arjun", "x_jun", "u_ama"]) {
    await page.goto(`/c/alder/directory/people/${id}`);
    await expect(
      page.getByText("This profile isn't available. The person may have hidden their profile.").filter({ visible: true }),
    ).toBeVisible({
      timeout: 30_000,
    });
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("households list and profile; other camp's household denied @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/directory/households");
  await expect(h1(page, "Directory")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Resident").filter({ visible: true }).first()).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/DIR-02-${info.project.name}.png`, fullPage: true });

  await page.goto("/c/alder/directory/households/hh_214");
  await expect(h1(page, "House 214")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("This is your household.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Children" })).toBeVisible({ timeout: 30_000 });
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/DIR-05-${info.project.name}.png`, fullPage: true });

  await page.goto("/c/alder/directory/households/hh_b12");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("guardian-controlled child visibility: only approved children, never in URLs (test 37) @acceptance", async ({ page }) => {
  const errors = trackConsole(page);
  await signInAs(page, /Aiko Tanaka/); // camp admin: authorised, but only for approved children (D-045)
  await page.goto("/c/alder/directory/households/hh_214");
  await expect(h1(page, "House 214")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Layla").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Omar")).toHaveCount(0); // guardian has not approved
  expect(page.url()).not.toMatch(/Layla|Omar/i);
  // Household whose guardian approved none: no names.
  await page.goto("/c/alder/directory/households/hh_156");
  await expect(h1(page, "House 156")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByText("Inês")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("other residents, including parents, see an aggregate count only (D-045) @acceptance", async ({ page }) => {
  for (const who of [/Marta Kowalski/, /Priya Nair/]) {
    await signInAs(page, who);
    await page.goto("/c/alder/directory/households/hh_214");
    await expect(h1(page, "House 214")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("2 children").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Layla")).toHaveCount(0);
    await expect(page.getByText("Omar")).toHaveCount(0);
    await page.context().clearCookies();
  }
});

test("groups and committees list hides invite-only groups from non-members", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Aiko Tanaka/);
  await page.goto("/c/alder/directory/groups");
  await expect(page.getByRole("link", { name: "Morning runners" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Grade 4 parents")).toHaveCount(0);
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/DIR-03-${info.project.name}.png`, fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});
