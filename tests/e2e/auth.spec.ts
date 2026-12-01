import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// AUTH-01..08 in mock mode. Single-use tokens (valid reset link, valid invitations) are covered by unit
// tests so parallel projects don't consume them; here we check their screens and error states.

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

const shot = (page: Page, id: string, project: string) =>
  page.screenshot({ path: `test-results/screens/${id}-${project}.png`, fullPage: true });

const unique = (p: string) => `e2e.${p}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@example.com`;

test("AUTH-01 sign in: validation, wrong password, lockout, rate limit, success @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to ConnectMint" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();

  await page.getByLabel("Email").fill("noor.haddad@alder.example");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Email").fill("bilal.qureshi@alder.example");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("link", { name: "Reset password" })).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Email").fill("sofia.marin@alder.example");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Too many attempts. Try again in 2 minutes.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  await expectAccessible(page);
  await shot(page, "AUTH-01", info.project.name);

  await page.reload();
  await page.getByLabel("Email").fill("noor.haddad@alder.example");
  await page.getByLabel("Password", { exact: true }).fill("connectmint-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AUTH-02 forgot password shows the same confirmation", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(unique("forgot"));
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Send again in/ })).toBeDisabled();
  await expectAccessible(page);
  await shot(page, "AUTH-02", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AUTH-03 reset link: token removed from URL, weak password, expired and used", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/reset-password?token=reset-valid-3h8k");
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("New password", { exact: true }).fill("password1234");
  await page.getByLabel("Confirm new password").fill("password1234");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText("This password has appeared in a data breach.")).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page);
  await shot(page, "AUTH-03", info.project.name);

  await page.goto("/reset-password?token=reset-expired-7d2m");
  await expect(page.getByText("This reset link has expired")).toBeVisible({ timeout: 15_000 });
  await page.goto("/reset-password?token=reset-used-5q9w");
  await expect(page.getByText("This reset link was already used")).toBeVisible({ timeout: 15_000 });
  await page.goto("/reset-password");
  await expect(page.getByRole("link", { name: "Send a new link" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AUTH-04 invitation states and existing account @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/invite/inv-admin-4m7q");
  await expect(page.getByText("You're invited to join Alder Grove as camp admin.")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Create account and join" }).click();
  await expect(page.getByText("Enter your full name.")).toBeVisible();
  await expectAccessible(page);
  await shot(page, "AUTH-04", info.project.name);

  await page.goto("/invite/inv-existing-2h6d");
  await page.getByLabel("Full name").fill("Noor Haddad");
  await page.getByLabel("Password", { exact: true }).fill("long enough password");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account and join" }).click();
  await expect(page.getByText("You already have a ConnectMint account with this email.")).toBeVisible({ timeout: 15_000 });

  await page.goto("/invite/inv-expired-9c1x");
  await expect(page.getByText("This invitation has expired")).toBeVisible({ timeout: 15_000 });
  await page.goto("/invite/inv-used-5t3w");
  await expect(page.getByText("This invitation was already used")).toBeVisible({ timeout: 15_000 });
  await page.goto("/invite/no-such-token");
  await expect(page.getByText("This invitation link isn't valid")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Alder Grove")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AUTH-06, AUTH-07, AUTH-05, AUTH-08: register, verify, join with a code @acceptance", async ({ page }, info) => {
  const errors = trackConsole(page);
  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1, name: "Set up ConnectMint for your camp" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "AUTH-06", info.project.name);

  // Start from the join page so the code waits in sessionStorage while the account is created.
  await page.goto("/join");
  await page.getByLabel("Enrollment code").fill("wrong-code");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("We couldn't find that code.")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Enrollment code").fill("ALDER-JOIN-2026");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByRole("heading", { name: "Create your account to join" })).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page);
  await shot(page, "AUTH-05", info.project.name);

  await page.getByLabel("Full name").fill("Rania Saleh");
  await page.getByLabel("Email").fill(unique("join"));
  await page.getByLabel("Password", { exact: true }).fill("long enough password");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/verify\?next=%2Fjoin/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expectAccessible(page);
  await shot(page, "AUTH-07", info.project.name);

  await page.getByRole("textbox", { name: "Verification code" }).fill("246810");
  await expect(page).toHaveURL(/\/join$/, { timeout: 30_000 });
  await expect(page.getByLabel("House number")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("House number").fill("999");
  await page.getByRole("button", { name: "Join Alder Grove" }).click();
  await expect(page.getByText("House 999 isn't in this camp.")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("House number").fill("214");
  await page.getByRole("button", { name: "Join Alder Grove" }).click();
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });

  await page.goto("/communities");
  await expect(page.getByRole("heading", { level: 1, name: "Your communities" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Alder Grove").first()).toBeVisible();
  await expect(page.getByText("Birch Hollow")).toHaveCount(0);
  await expectAccessible(page);
  await shot(page, "AUTH-08", info.project.name);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("AUTH-08 empty state for a verified user with no community", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("lena.fischer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("connectmint-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/communities$/, { timeout: 30_000 });
  await expect(page.getByText("Your communities show here")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Set up a camp" })).toBeVisible();
});
