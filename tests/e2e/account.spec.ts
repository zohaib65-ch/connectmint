import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// My Account (ACC-01 to ACC-07) in mock mode. Avoids flows that change shared state other agents depend on.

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
  await expect(page).toHaveURL(/\/c\/[a-z]+\//, { timeout: 30_000 });
}

const h1 = (page: Page, name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 30_000 });
const shot = (page: Page, id: string, project: string) =>
  page.screenshot({ path: `test-results/screens/${id}-${project}.png`, fullPage: true });

test("profile, roles and account navigation", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Daniel Okafor/);
  await page.goto("/c/alder/account");
  await h1(page, "My account");
  await expect(page.getByLabel("Full name")).toHaveValue("Daniel Okafor");
  await expect(page.getByText("Your profile is the same in all your communities.")).toBeVisible();
  await expect(page.getByText("Committee chair", { exact: true })).toBeVisible();
  await expect(page.getByText("Finance officer", { exact: true })).toBeVisible();
  const desktop = (page.viewportSize()?.width ?? 0) >= 1024;
  const nav = desktop ? page.getByRole("navigation", { name: "Account" }) : page.getByRole("navigation", { name: "Account pages" });
  await expect(nav.getByRole("link", { name: /Privacy/ })).toBeVisible();
  if (desktop) await expect(nav.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Phone").fill("12");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Enter a phone number with 7 to 20 digits.")).toBeVisible();
  await page.getByLabel("Phone").fill("+971 55 902 1174");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page);
  await shot(page, "ACC-01", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("guardian controls child visibility; children stay out of URLs @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/account/privacy");
  await h1(page, "Privacy");
  const children = page.getByTestId("child-visibility");
  await expect(children).toHaveCount(2);
  await expect(page.getByText(/Children's details never appear in the public directory/)).toBeVisible();
  await expect(page).not.toHaveURL(/Layla|Omar|ch_/);
  await expectAccessible(page);
  await shot(page, "ACC-02", info.project.name);
  await page.getByRole("button", { name: "Save privacy settings" }).click();
  await expect(page.getByText(/Privacy settings saved|changed on another device/)).toBeVisible({ timeout: 15_000 });
  await expect(page).not.toHaveURL(/Layla|Omar|ch_/);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("crew members are told privacy is for residents", async ({ page }) => {
  await signInAs(page, /Ravi Menon/);
  await page.goto("/c/alder/account/privacy");
  await expect(page.getByText(/Privacy settings are for residents/)).toBeVisible({ timeout: 30_000 });
});

test("interests and notification preferences", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Noor Haddad/);
  await page.goto("/c/alder/account/interests");
  await h1(page, "Interests");
  await expect(page.getByText(/\d+ selected/)).toBeVisible();
  await expectAccessible(page);
  await shot(page, "ACC-03", info.project.name);

  await page.goto("/c/alder/account/notifications");
  await h1(page, "Notifications");
  await expect(page.getByRole("switch", { name: "Bus duty by push" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Urgent and safety by push" })).toBeDisabled();
  await expect(page.getByText("Until you turn it back on").first()).toBeVisible();
  await expectAccessible(page);
  await shot(page, "ACC-04", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("non-bus residents don't see Bus duty notifications", async ({ page }) => {
  await signInAs(page, /Priya Nair/);
  await page.goto("/c/alder/account/notifications");
  await h1(page, "Notifications");
  await expect(page.getByRole("switch", { name: "Events by push" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Bus duty by push" })).toHaveCount(0);
});

test("household corrections: request, then withdraw", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Priya Nair/);
  await page.goto("/c/alder/account/household");
  await h1(page, "My household");
  await expect(page.getByText("Arjun Nair")).toBeVisible();
  await page.getByRole("button", { name: "Request correction" }).click();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Choose what needs fixing.")).toBeVisible();
  await page.getByRole("combobox", { name: "What needs fixing" }).click();
  const field = info.project.name === "w390" ? "Membership status" : "Add a member";
  await page.getByRole("option", { name: field }).click();
  await page.getByLabel("Correct value").fill(info.project.name === "w390" ? "Active" : "Meera Nair");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/Correction requested|already have an open request/)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");
  await expectAccessible(page);
  await shot(page, "ACC-05", info.project.name);
  const row = page.getByTestId("correction").filter({ hasText: field }).filter({ hasText: "Open" }).first();
  await row.getByRole("button", { name: /Withdraw/ }).click();
  await page.getByRole("button", { name: "Withdraw request" }).click();
  await expect(page.getByText("Request withdrawn")).toBeVisible({ timeout: 15_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("security: wrong current password, sessions listed", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Karim Haddad/);
  await page.goto("/c/alder/account/security");
  await h1(page, "Password and sessions");
  await expect(page.getByText("This device")).toBeVisible();
  await page.getByLabel("Current password").fill("not-my-password");
  await page.getByLabel("New password", { exact: true }).fill("a-much-longer-password");
  await page.getByLabel("Confirm new password").fill("a-much-longer-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That's not your current password.")).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page);
  await shot(page, "ACC-06", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("communities: only own camps, the only admin can't leave", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signInAs(page, /Aiko Tanaka/);
  await page.goto("/c/alder/account/communities");
  await h1(page, "My communities");
  await expect(page.getByText("Birch Hollow")).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, "ACC-07", info.project.name);
  await page.getByRole("button", { name: "More actions for Alder Grove" }).click();
  await page.getByRole("menuitem", { name: "Leave community" }).click();
  const leave = page.getByRole("button", { name: "Leave", exact: true });
  await expect(leave).toBeDisabled();
  await page.getByLabel("Type Alder Grove to confirm").fill("Alder Grove");
  await leave.click();
  await expect(page.getByText("You're the only camp admin. Make someone else an admin before you leave.")).toBeVisible({ timeout: 15_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});
