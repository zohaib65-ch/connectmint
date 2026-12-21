import { expect, test, type Browser, type Page } from "@playwright/test";

// M4 acceptance demos (docs/testing-and-decisions.md, "M4 acceptance demos"), the agreement demos, MFA and the
// notification screens. Mock mode on a fresh server (fresh demo data). Serial: later steps rely on earlier ones.
// Accounts sign in by the mock session cookie, except MFA, which goes through the real sign-in form.

test.describe.configure({ mode: "serial" });
test.use({ screenshot: "off", trace: "off" });
test.setTimeout(90_000);

const ID = {
  leila: "u_leila", ama: "u_ama", hassan: "u_biz_hassan", samir: "u_samir", adjoa: "u_adjoa", noor: "u_noor",
  claire: "u_biz_claire", yusra: "u_biz_yusra", petra: "u_petra", lucas: "u_lucas", admin: "u_aiko", priya: "u_priya",
} as const;
const b = "/business/harbor-pine";
const h = "/homeconnect/asante-family";

async function as(browser: Browser, baseURL: string, who: keyof typeof ID): Promise<Page> {
  const ctx = await browser.newContext({ timezoneId: "Asia/Dubai", locale: "en-GB" });
  await ctx.addCookies([{ name: "cm_session", value: `mock.${ID[who]}`, domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
  return ctx.newPage();
}
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator("h1").first().waitFor({ timeout: 20_000 });
}
const body = (page: Page) => page.locator("main").first();

test.beforeEach(({}, info) => test.skip(info.project.name !== "w1280", "acceptance runs once, at 1280"));

test("1 · business without a camp (Leila)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "leila");
  await open(p, "/business/new");
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(body(p)).not.toContainText(/Alder|camp link/i);
});

test("2 · context switching without leaks (Ama)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "ama");
  await open(p, b);
  await expect(body(p)).toContainText(/Marina/);
  await expect(body(p)).not.toContainText(/Noor Haddad|Asante/);
  await open(p, `${b}/settings/billing`);
  await expect(body(p)).toContainText(/permission|can't|don't have access|not available/i);
  await open(p, "/homeconnect/osei-family");
  await expect(body(p)).not.toContainText(/Harbor & Pine internal/i);
});

test("3 · coordinator approves within the limit; over the limit is blocked (Hassan → Samir)", async ({ browser, baseURL }) => {
  const hp = await as(browser, baseURL!, "hassan");
  const sp = await as(browser, baseURL!, "samir");
  const hReq = `${b}/marketplace/requests/cr_evt_1`;
  const sReq = "/c/alder/marketplace/requests/cr_evt_1";
  const quote = async (amount: string) => {
    await open(hp, hReq);
    await hp.getByRole("button", { name: "Send quote" }).first().click();
    const d = hp.getByRole("dialog");
    await d.getByLabel(/Amount/).fill(amount);
    await d.getByRole("button", { name: "Send quote" }).click();
    await expect(d).toBeHidden({ timeout: 20_000 });
  };
  await quote("2500");
  await open(sp, sReq);
  await expect(body(sp)).toContainText(/above your delegated spending limit/);
  await expect(sp.getByRole("button", { name: "Approve quote" }).first()).toBeDisabled();
  await quote("1800");
  await open(sp, sReq);
  await sp.getByRole("button", { name: "Approve quote" }).first().click();
  const d = sp.getByRole("dialog");
  await expect(d).toContainText(/within your delegated limit/);
  await d.getByRole("button", { name: "Approve quote" }).click();
  await expect(d).toBeHidden({ timeout: 20_000 });
  await open(sp, sReq);
  await expect(body(sp)).toContainText(/Approved the quote within the delegated limit/);
});

test("4 · household sees only shared updates (Adjoa)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "adjoa");
  await open(p, `${h}/services?tab=requests`);
  await expect(body(p)).toContainText("CR-2095");
  await expect(body(p)).not.toContainText(/internal note/i);
});

test("5 · provider sees no member data (Hassan, Yusra)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "hassan");
  for (const path of ["/c/alder/directory", "/homeconnect/varga-family"]) {
    await p.goto(path);
    await expect(p.locator("body")).toContainText(/not available|can't open|don't have access|can't find/i);
    await expect(p.locator("body")).not.toContainText(/Varga household members|Noor Haddad/);
  }
  const y = await as(browser, baseURL!, "yusra");
  await open(y, "/business/swift-coaches/transport");
  await expect(body(y)).toContainText(/rider/i);
});

test("6 · selective listing: untick HomeConnect and it disappears (Hassan, Adjoa, Noor)", async ({ browser, baseURL }) => {
  const hp = await as(browser, baseURL!, "hassan");
  const setHome = async (on: boolean) => {
    await open(hp, `${b}/marketplace?tab=profile`);
    const box = hp.getByRole("switch", { name: /HomeConnect/ });
    if ((await box.getAttribute("aria-checked")) !== String(on)) await box.click();
    await hp.getByRole("button", { name: "Save profile" }).click();
    await expect(hp.getByText(/saved/i).first()).toBeVisible({ timeout: 20_000 });
  };
  const a = await as(browser, baseURL!, "adjoa");
  await open(a, `${h}/services`);
  await expect(body(a)).toContainText("Harbor & Pine");
  await expect(body(a)).not.toContainText("Saffron Table");
  await setHome(false);
  await open(a, `${h}/services`);
  await expect(body(a)).not.toContainText("Harbor & Pine");
  const n = await as(browser, baseURL!, "noor");
  await open(n, "/c/alder/marketplace");
  await expect(body(n)).toContainText("Harbor & Pine");
  await expect(body(n)).toContainText("Saffron Table");
  await setHome(true); // leave the demo as it was
});

test("7 · schedule: a conflicting shift is blocked; an approved swap is recorded in History (Claire)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "claire");
  await open(p, `${b}/schedule`);
  await p.getByRole("button", { name: /add shift/i }).first().click();
  const d = p.getByRole("dialog");
  for (const [field, time] of [["Starts", "05:00"], ["Ends", "23:30"]] as const) {
    await d.getByLabel(field, { exact: true }).click();
    await p.getByRole("option", { name: time, exact: true }).click();
  }
  await expect(d).toContainText(/10 h|hours|conflict/i, { timeout: 20_000 });
  await expect(d.getByRole("button", { name: /^(Add shift|Save shift)$/ })).toBeDisabled();
  await d.getByRole("button", { name: /close|cancel/i }).first().click();
  await open(p, `${b}/schedule/swaps`);
  await p.getByRole("button", { name: "Approve swap" }).first().click();
  await expect(p.getByText(/approved/i).first()).toBeVisible({ timeout: 20_000 });
  await open(p, `${b}/schedule/history`);
  await expect(body(p)).toContainText(/swap/i);
  await expect(body(p)).toContainText(/Claire/);
});

test("8 · audit trail on quote, invoice and job (Claire)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "claire");
  for (const [from, match] of [[`${b}/finance/quotes`, /\/finance\/quotes\/[^/?#]+$/], [`${b}/finance`, /\/finance\/invoices\/[^/?#]+$/], [`${b}/bookings/jobs`, /\/bookings\/jobs\/[^/?#]+$/]] as const) {
    await open(p, from);
    const href = (await p.$$eval("a[href]", (as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname))).find((x) => match.test(x));
    expect(href, `a detail link on ${from}`).toBeTruthy();
    await open(p, href!);
    await expect(body(p)).toContainText(/history/i);
  }
});

test("9 · downgrade locks features without deleting data (Hassan)", async ({ browser, baseURL }) => {
  const p = await as(browser, baseURL!, "hassan");
  await open(p, `${b}/inventory`);
  const before = (await body(p).innerText()).length;
  expect(before).toBeGreaterThan(200);
  const move = async (label: string) => {
    await open(p, `${b}/settings/billing`);
    await p.getByRole("button", { name: label }).first().click();
    if (label.startsWith("Upgrade")) {
      // Upgrades go through checkout (mock checkout page in demo mode), then back to billing.
      await p.waitForURL(/\/provider\/checkout/, { timeout: 20_000 });
      await p.getByRole("button", { name: "Continue" }).click();
      await p.waitForURL(/\/settings\/billing/, { timeout: 20_000 });
      return;
    }
    // Downgrades ask to confirm and list what gets locked.
    const d = p.getByRole("alertdialog").or(p.getByRole("dialog"));
    await expect(d).toContainText(/locked|kept/i);
    await d.getByRole("button", { name: /^Move to / }).click();
    await expect(d).toBeHidden({ timeout: 20_000 });
  };
  // A rerun on the same server may start on Team: put the workspace back on Pro first.
  await open(p, `${b}/settings/billing`);
  if (await p.getByRole("button", { name: "Upgrade to Business Pro" }).count()) await move("Upgrade to Business Pro");
  await move("Move to Business Team");
  await open(p, `${b}/inventory`);
  await expect(p.locator("body")).toContainText(/records are kept and can be exported/);
  await expect(p.locator("body")).toContainText(/plan/i);
  await move("Upgrade to Business Pro"); // upgrading restores them
  await open(p, `${b}/inventory`);
  await expect(p.locator("body")).not.toContainText(/records are kept and can be exported/);
  expect((await body(p).innerText()).length).toBeGreaterThan(before * 0.8);
});

test("10 · revoking a grant stops future exchange (Adjoa → Hassan; Petra)", async ({ browser, baseURL }) => {
  const a = await as(browser, baseURL!, "adjoa");
  await open(a, `${h}/integrations`);
  const row = a.getByRole("row").filter({ hasText: /Harbor & Pine/ }).filter({ has: a.getByRole("button", { name: "Revoke" }) }).first();
  await row.getByRole("button", { name: "Revoke" }).click();
  const d = a.getByRole("dialog");
  await d.getByLabel(/Reason/).fill("Moving to another provider");
  await d.getByRole("button", { name: "Revoke grant" }).click();
  await expect(d).toBeHidden({ timeout: 20_000 });
  await open(a, `${h}/integrations`);
  await expect(body(a)).toContainText(/Revoked/);
  const hp = await as(browser, baseURL!, "hassan");
  await open(hp, `${b}/marketplace/requests/cr_hh_1`);
  await expect(body(hp)).toContainText(/no more information is exchanged|Exchange stopped|exchange stopped/i);
  // The next steps stay visible but are disabled, each with the reason.
  const steps = hp.getByRole("button", { name: /Start work|Post update|Schedule and assign|Mark complete/ });
  for (let i = 0; i < (await steps.count()); i++) await expect(steps.nth(i)).toBeDisabled();
  await expect(body(hp)).toContainText(/integration grant has ended/);
  const pv = await as(browser, baseURL!, "petra");
  await open(pv, "/homeconnect/varga-family/integrations");
  await expect(body(pv)).toContainText(/Revoked/);
});

test("agreement · transport (Lucas, Yusra) and invoices across suites", async ({ browser, baseURL }) => {
  const y = await as(browser, baseURL!, "yusra");
  await open(y, "/business/swift-coaches/transport");
  await expect(body(y)).toContainText(/Minibus 3/);
  const hp = await as(browser, baseURL!, "hassan");
  await open(hp, `${b}/marketplace`);
  await expect(body(hp)).toContainText("CR-2095");
  const am = await as(browser, baseURL!, "ama");
  await open(am, "/homeconnect/osei-family/integrations");
  await expect(body(am)).toContainText(/calendar/i);
});

test("MFA · Priyanka signs in with 123456", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel(/email/i).first().fill("priyanka@harborpine.example");
  await page.getByLabel(/password/i).first().fill("collabmint-demo");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await page.waitForURL(/\/mfa/, { timeout: 30_000 });
  await page.getByLabel(/code/i).first().fill("123456");
  await page.getByRole("button", { name: /verify|continue/i }).first().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/mfa"), { timeout: 30_000 });
});

test("notifications · inbox, settings and devices in all three apps; bus alert targeting", async ({ browser, baseURL }) => {
  const checks: [keyof typeof ID, string][] = [
    ["noor", "/c/alder/notifications"], ["noor", "/c/alder/account/notifications"],
    ["adjoa", `${h}/notifications`], ["adjoa", `${h}/notifications/settings`],
    ["hassan", `${b}/notifications`], ["hassan", `${b}/notifications/settings`], ["hassan", `${b}/notifications/admin`],
    ["admin", "/c/alder/notifications/admin"],
  ];
  for (const [who, path] of checks) {
    const p = await as(browser, baseURL!, who);
    await open(p, path);
    if (path.endsWith("settings") || path.includes("account/")) await expect(body(p)).toContainText(/Quiet hours/i);
    await p.context().close();
  }
  const priya = await as(browser, baseURL!, "priya");
  await open(priya, "/c/alder/notifications");
  await expect(body(priya)).not.toContainText(/bus/i);
});
