import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Social wall (WAL-01, WAL-02, WAL-03). Acceptance test 40 plus tenant isolation (1, 15). Posts get a unique
// suffix so both viewports and other agents can run against the same demo store.

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking, JSON.stringify(blocking.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), null, 2)).toEqual([]);
}

function trackConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function signIn(page: Page, name: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name }).click();
  await expect(page).toHaveURL(/\/c\/alder\//, { timeout: 30_000 });
}

const tag = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

test("wall feed, posting, poll and screenshots @acceptance @at-40", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/);
  await page.goto("/c/alder/wall");
  await expect(page.getByRole("heading", { level: 1, name: "Social wall" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Official").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Selling a barely used treadmill")).toHaveCount(0); // Noor blocked Oliver
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/WAL-01-${info.project.name}.png` });

  // Post without approval: it shows at the top straight away.
  const body = `Evening walk round the lake at 18:00, all welcome ${tag()}`;
  await page.getByRole("button", { name: "Share something with the camp" }).click();
  await page.getByLabel("Text", { exact: true }).fill(body);
  await page.getByRole("form", { name: "New post" }).locator("button[type=submit]").click();
  await expect(page.getByRole("region", { name: "Posts" }).getByText(body)).toBeVisible({ timeout: 15_000 });

  // Poll.
  const q = `Best night for a quiz ${tag()}`;
  await page.getByRole("button", { name: "Share something with the camp" }).click();
  await page.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Poll" }).click();
  await page.getByRole("button", { name: "Post poll" }).click();
  await expect(page.getByText("Ask a question for your poll.")).toBeVisible();
  await page.getByLabel("Poll question").fill(q);
  await page.getByLabel("Option 1").fill("Tuesday");
  await page.getByLabel("Option 2").fill("Thursday");
  await page.getByRole("button", { name: "Post poll" }).click();
  const poll = page.getByRole("region", { name: q });
  await expect(poll).toBeVisible({ timeout: 15_000 });
  await poll.getByText("Thursday").first().click();
  await poll.getByRole("button", { name: "Vote" }).click();
  await expect(poll.getByRole("button", { name: "Change vote" })).toBeVisible({ timeout: 15_000 });

  // Search writes ?q=.
  await page.getByRole("searchbox", { name: "Search the wall" }).fill("quickfix");
  await page.getByRole("searchbox", { name: "Search the wall" }).press("Enter");
  await expect(page).toHaveURL(/q=quickfix/);
  await expect(page.getByText("Does anyone know a good plumber").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("threaded reply on a post @acceptance @at-40", async ({ page }, info) => {
  const errors = trackConsole(page);
  await signIn(page, /Priya Nair/);
  await page.goto("/c/alder/wall/wp_ladder");
  await expect(page.getByRole("heading", { level: 1, name: "Post" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Answered").first()).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/screens/WAL-02-${info.project.name}.png` });

  const first = page.getByRole("article", { name: "Comment by Hannah Becker" }).first();
  await first.getByRole("button", { name: "Reply" }).click();
  const reply = `Thanks, booking him for Saturday ${tag()}`;
  const box = page.getByLabel("Reply to Hannah Becker");
  await expect(box).toHaveValue(/@Hannah Becker/);
  await box.fill(`@Hannah Becker ${reply}`);
  await page.getByRole("button", { name: "Reply", exact: true }).last().click();
  await expect(page.getByText(reply)).toBeVisible({ timeout: 15_000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("report goes to the moderation queue and the admin removes it @acceptance @at-40", async ({ browser }, info) => {
  const resident = await browser.newPage({ viewport: info.project.use.viewport ?? undefined });
  await signIn(resident, /Priya Nair/);
  await resident.goto("/c/alder/wall");
  const body = `Cheap watches, message me for the link ${tag()}`;
  await resident.getByRole("button", { name: "Share something with the camp" }).click();
  await resident.getByLabel("Text", { exact: true }).fill(body);
  await resident.getByRole("form", { name: "New post" }).locator("button[type=submit]").click();
  await expect(resident.getByRole("region", { name: "Posts" }).getByText(body)).toBeVisible({ timeout: 15_000 });
  await resident.close();

  const page = await browser.newPage({ viewport: info.project.use.viewport ?? undefined });
  const errors = trackConsole(page);
  await signIn(page, /Noor Haddad/);
  await page.goto("/c/alder/wall");
  const card = page.getByRole("article").filter({ hasText: body }).filter({ visible: true }).first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Post options" }).click();
  await page.getByRole("menuitem", { name: "Report post" }).click();
  await page.getByRole("radio", { name: "Spam" }).click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent").first()).toBeVisible({ timeout: 15_000 });
  await page.close();

  const admin = await browser.newPage({ viewport: info.project.use.viewport ?? undefined });
  const adminErrors = trackConsole(admin);
  await signIn(admin, /Aiko Tanaka/);
  await admin.goto("/c/alder/admin/moderation?sort=-firstReportedAt");
  await expect(admin.getByRole("heading", { level: 1, name: "Moderation" })).toBeVisible({ timeout: 30_000 });
  await expectAccessible(admin);
  await admin.screenshot({ path: `test-results/screens/WAL-03-${info.project.name}.png` });
  await admin.getByRole("link", { name: body }).filter({ visible: true }).first().click();
  await admin.getByRole("button", { name: "Decide" }).click();
  await admin.getByRole("radio", { name: /Remove content/ }).click();
  await admin.getByLabel("Reason").fill("Advertising is not allowed on the wall.");
  await admin.getByRole("button", { name: "Save decision" }).click();
  await expect(admin.getByText("Content removed").first()).toBeVisible({ timeout: 15_000 });
  await admin.goto("/c/alder/wall");
  await expect(admin.getByRole("heading", { level: 1, name: "Social wall" })).toBeVisible({ timeout: 30_000 });
  await expect(admin.getByText(body)).toHaveCount(0);
  expect([...errors, ...adminErrors], [...errors, ...adminErrors].join("\n")).toEqual([]);
  await admin.close();
});

test("moderation is denied without moderation.manage; other camps' posts are invisible @acceptance @at-01", async ({ page }) => {
  await signIn(page, /Noor Haddad/);
  await page.goto("/c/alder/admin/moderation");
  await expect(page.getByText("Moderation is for camp admins and coordinators with moderation rights.")).toBeVisible({ timeout: 30_000 });
  await page.goto("/c/alder/wall/wp_b1");
  await expect(page.getByText("This post isn't available. It may have been removed.")).toBeVisible({ timeout: 30_000 });
  await page.goto("/c/birch/wall");
  await expect(page.getByText("You don't have access to this community").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
});
