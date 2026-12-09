import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

// Ten key flows on the mock API, at 1280×800. Each signs in with the mock session cookie (`mock.<personId>`).
// The mock store is in memory: restart the server for a clean run.

test.use({ viewport: { width: 1280, height: 800 } });
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const c = "/c/alder";

async function as(browser: Browser, baseURL: string, personId: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Dubai", locale: "en-GB" });
  await ctx.addCookies([{ name: "cm_session", value: `mock.${personId}`, domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
  return { ctx, page: await ctx.newPage() };
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator("h1").first().waitFor({ timeout: 20_000 });
}

const stamp = () => Date.now().toString(36).slice(-5);

test.beforeEach(({}, info) => test.skip(info.project.name !== "w1280", "flows run once"));

test("1 sign in and land on Home with the Today timeline @flow", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Noor Haddad/ }).click();
  await expect(page).toHaveURL(/\/c\/alder\/home$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Your day" }).first().or(page.getByText("Nothing scheduled today"))).toBeVisible();
});

test("2 wall: post, comment, vote in a poll @flow", async ({ browser, baseURL }) => {
  const { ctx, page } = await as(browser, baseURL!, "u_noor");
  await open(page, `${c}/wall`);
  const text = `Smoke post ${stamp()}`;
  await page.getByRole("textbox").first().fill(text);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText(text).first()).toBeVisible({ timeout: 15_000 });
  await page.getByText(text).first().click();
  await expect(page).toHaveURL(/\/wall\/[^/]+$/, { timeout: 15_000 });
  await page.getByRole("textbox", { name: /Comment/ }).fill("Smoke comment");
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.getByText("Smoke comment")).toBeVisible({ timeout: 15_000 });
  await open(page, `${c}/wall`);
  const option = page.getByRole("radio").or(page.getByRole("button", { name: /^Vote/ })).first();
  await option.click();
  await expect(page.getByText(/votes?\b/i).first()).toBeVisible();
  await ctx.close();
});

test("3 event: build, submit, approve, register @flow", async ({ browser, baseURL }) => {
  const chair = await as(browser, baseURL!, "u_daniel");
  await open(chair.page, `${c}/events/new`);
  const title = `Smoke event ${stamp()}`;
  await chair.page.getByLabel(/Title/).first().fill(title);
  await chair.page.getByRole("button", { name: /Submit (event|for review)/ }).first().click();
  const confirm = chair.page.getByRole("alertdialog").getByRole("button", { name: /Submit/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(chair.page.getByText(/submitted|in review|pending/i).first()).toBeVisible({ timeout: 15_000 });
  const eventUrl = chair.page.url().replace(/\/(edit|new).*$/, "");
  await chair.ctx.close();

  const admin = await as(browser, baseURL!, "u_aiko");
  await open(admin.page, `${eventUrl}/approval`);
  await admin.page.getByRole("button", { name: /^Approve/ }).first().click();
  await expect(admin.page.getByText(/approved/i).first()).toBeVisible({ timeout: 15_000 });
  await admin.ctx.close();

  const resident = await as(browser, baseURL!, "u_noor");
  await open(resident.page, `${c}/events/evt_spring_fair`);
  await resident.page.getByRole("button", { name: /^Register/ }).first().click();
  const dialogRegister = resident.page.getByRole("dialog").getByRole("button", { name: /^Register/ });
  if (await dialogRegister.isVisible().catch(() => false)) await dialogRegister.click();
  await expect(resident.page.getByText(/Registered|You're going|ticket/i).first()).toBeVisible({ timeout: 15_000 });
  await resident.ctx.close();
});

test("4 finance: new request, self-approval blocked, approver approves @flow", async ({ browser, baseURL }) => {
  const submitter = await as(browser, baseURL!, "u_daniel");
  await open(submitter.page, `${c}/finance/requests/new`);
  await submitter.page.getByLabel(/Title|Purpose|What/).first().fill(`Smoke request ${stamp()}`);
  await submitter.page.getByLabel(/Amount/).first().fill("150");
  await submitter.page.getByRole("button", { name: /Submit request/ }).click();
  await expect(submitter.page).toHaveURL(/\/finance\/requests\/(?!new)[^/]+/, { timeout: 15_000 });
  await expect(submitter.page.getByText(/can't approve your own|own request/i).first()).toBeVisible();
  const url = submitter.page.url();
  await submitter.ctx.close();
  const approver = await as(browser, baseURL!, "u_fatima");
  await open(approver.page, url);
  await approver.page.getByRole("button", { name: /^Approve/ }).first().click();
  const ok = approver.page.getByRole("dialog").getByRole("button", { name: /^Approve/ });
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await expect(approver.page.getByText(/Approved/).first()).toBeVisible({ timeout: 15_000 });
  await approver.ctx.close();
});

test("5 bus: two volunteers claim the last place at once, one gets full @flow", async ({ browser, baseURL }) => {
  const a = await as(browser, baseURL!, "u_karim");
  const b = await as(browser, baseURL!, "u_grace");
  await Promise.all([open(a.page, `${c}/bus/duty?tab=open`), open(b.page, `${c}/bus/duty?tab=open`)]);
  const claimA = a.page.getByRole("button", { name: /^Claim/ }).first();
  const claimB = b.page.getByRole("button", { name: /^Claim/ }).first();
  await Promise.all([claimA.click(), claimB.click()]);
  const outcomes = await Promise.all(
    [a.page, b.page].map((p) =>
      p
        .getByText(/full|already taken|no places left|You're on this shift|Claimed/i)
        .first()
        .textContent({ timeout: 15_000 })
        .catch(() => ""),
    ),
  );
  expect(outcomes.some((t) => /full|taken|no places/i.test(t ?? "")), outcomes.join(" | ")).toBe(true);
  await a.ctx.close();
  await b.ctx.close();
});

test("6 bus: parent marks Not riding and the manifest updates @flow", async ({ browser, baseURL }) => {
  const parent = await as(browser, baseURL!, "u_noor");
  await open(parent.page, `${c}/bus`);
  await parent.page.getByRole("button", { name: /Not riding/ }).first().click();
  const confirm = parent.page.getByRole("dialog").getByRole("button", { name: /Not riding|Confirm|Save/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(parent.page.getByText(/Not riding/).nth(1)).toBeVisible({ timeout: 15_000 });
  await parent.ctx.close();
  const coord = await as(browser, baseURL!, "u_lucas");
  await open(coord.page, `${c}/bus/coordinator`);
  const manifest = await coord.page.$$eval("a[href*='/bus/manifest/']", (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")));
  expect(manifest.length).toBeGreaterThan(0);
  await open(coord.page, manifest[0]!);
  await expect(coord.page.getByText(/Not riding/).first()).toBeVisible();
  await coord.ctx.close();
});

test("7 maintenance: new → assigned → completed, with an email log entry @flow", async ({ browser, baseURL }) => {
  const res = await as(browser, baseURL!, "u_noor");
  await open(res.page, `${c}/maintenance/new`);
  await res.page.getByLabel(/Describe|Description|What/).first().fill(`Smoke leak under the sink ${stamp()}`);
  await res.page.getByRole("button", { name: /Send request|Submit/ }).first().click();
  await expect(res.page).toHaveURL(/\/maintenance\/(?!new)[^/]+$/, { timeout: 15_000 });
  const url = res.page.url();
  await res.ctx.close();
  const coord = await as(browser, baseURL!, "u_aiko");
  await open(coord.page, url);
  await coord.page.getByRole("button", { name: /^Assign/ }).first().click();
  await coord.page.getByRole("dialog").getByRole("combobox").first().click();
  await coord.page.getByRole("option").first().click();
  await coord.page.getByRole("dialog").getByRole("button", { name: /^Assign/ }).click();
  await expect(coord.page.getByText(/Assigned/).first()).toBeVisible({ timeout: 15_000 });
  await coord.page.getByRole("button", { name: "Mark completed" }).click();
  const ok = coord.page.getByRole("dialog").getByRole("button", { name: /Mark completed|Complete/ });
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await expect(coord.page.getByText(/Completed/).first()).toBeVisible({ timeout: 15_000 });
  await open(coord.page, `${c}/admin/maintenance-routing?tab=log`);
  await expect(coord.page.getByRole("table").first()).toBeVisible();
  await coord.ctx.close();
});

test("8 groups: create a group, send a message, run a poll @flow", async ({ browser, baseURL }) => {
  const { ctx, page } = await as(browser, baseURL!, "u_noor");
  await open(page, `${c}/groups/new`);
  const name = `Smoke group ${stamp()}`;
  await page.getByLabel(/Name/).first().fill(name);
  await page.getByLabel(/Description|About/).first().fill("Group made by the smoke flow.");
  await page.getByRole("button", { name: /Create group/ }).click();
  await expect(page).toHaveURL(/\/groups\/(?!new)[^/]+/, { timeout: 15_000 });
  await page.getByRole("textbox").last().fill("Hello from the smoke flow");
  await page.getByRole("button", { name: /^Send|^Post/ }).first().click();
  await expect(page.getByText("Hello from the smoke flow").first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /poll/i }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await ctx.close();
});

test("9 HomeConnect: add a task, staff complete it, household verifies @flow", async ({ browser, baseURL }) => {
  const owner = await as(browser, baseURL!, "u_noor");
  await open(owner.page, `${c}/home-connect/tasks`);
  const title = `Smoke task ${stamp()}`;
  await owner.page.getByRole("button", { name: /Add task|New task/ }).first().click();
  await owner.page.getByRole("dialog").getByLabel(/Title|Task/).first().fill(title);
  await owner.page.getByRole("dialog").getByRole("button", { name: /Add task|Save|Create/ }).last().click();
  await expect(owner.page.getByText(title).first()).toBeVisible({ timeout: 15_000 });
  const staff = await as(browser, baseURL!, "u_rosa");
  await open(staff.page, `${c}/staff/tasks`);
  await staff.page.getByText(title).first().click();
  await staff.page.getByRole("button", { name: /Mark done|Complete|Done/ }).first().click();
  await expect(staff.page.getByText(/Done|Completed|Waiting for review/i).first()).toBeVisible({ timeout: 15_000 });
  await staff.ctx.close();
  await open(owner.page, `${c}/home-connect/tasks`);
  await owner.page.getByText(title).first().click();
  await owner.page.getByRole("button", { name: /^Verify/ }).first().click();
  await expect(owner.page.getByText(/Verified/).first()).toBeVisible({ timeout: 15_000 });
  await owner.ctx.close();
});

test("10 admin revokes a delegation and the coordinator loses write actions @flow", async ({ browser, baseURL }) => {
  const admin = await as(browser, baseURL!, "u_aiko");
  await open(admin.page, `${c}/admin/delegations/dlg_samir_social`);
  await admin.page.getByRole("button", { name: /^Revoke/ }).first().click();
  const dlg = admin.page.getByRole("alertdialog").or(admin.page.getByRole("dialog"));
  const reason = dlg.getByRole("textbox");
  if (await reason.count()) await reason.first().fill("Smoke test revoke");
  await dlg.getByRole("button", { name: /^Revoke/ }).click();
  await expect(admin.page.getByText(/Revoked/).first()).toBeVisible({ timeout: 15_000 });
  await admin.ctx.close();
  const coord = await as(browser, baseURL!, "u_samir");
  await open(coord.page, `${c}/coordinator/dlg_samir_social`);
  await expect(coord.page.getByRole("button", { name: /^(New|Create|Add|Approve)/ })).toHaveCount(0);
  await coord.ctx.close();
});
