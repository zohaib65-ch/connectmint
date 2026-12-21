import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// M4 smoke crawl: every BusinessConnect route plus marketplace, integration and notification routes in camp and
// household, /directory, /help/notifications and /mfa, at 390×844 and 1280×800. Prints one line per failure.
// Mock mode: the session is the mock token `mock.<personId>` in the session cookie.

const P = {
  anon: null,
  hassan: "u_biz_hassan", // Harbor & Pine owner
  yusra: "u_biz_yusra", // Swift Coaches
  priyanka: "u_biz_priyanka", // MFA enrolled
  noor: "u_noor",
  samir: "u_samir",
  admin: "u_aiko",
  adjoa: "u_adjoa",
  ama: "u_ama",
} as const;
type Who = keyof typeof P;
type Route = { path?: string; as: Who; find?: { from: string; match: RegExp } };

const b = "/business/harbor-pine";
const BIZ = [
  "", "/assistant", "/automation", "/bookings", "/bookings/contracts", "/bookings/dispatch", "/bookings/forms", "/bookings/jobs",
  "/bookings/requests", "/bookings/services", "/clients", "/clients/appointments", "/clients/follow-ups", "/clients/inquiries",
  "/compliance", "/finance", "/finance/expenses", "/finance/pay", "/finance/quotes", "/integrations", "/inventory",
  "/inventory/movements", "/inventory/purchases", "/inventory/suppliers", "/marketplace", "/messages", "/notifications",
  "/notifications/admin", "/notifications/settings", "/portal", "/portal/invoices", "/portal/quotes", "/portal/request", "/reports",
  "/schedule", "/schedule/clock", "/schedule/history", "/schedule/swaps", "/schedule/timesheets", "/security", "/settings",
  "/settings/billing", "/settings/locations", "/settings/roles", "/tasks", "/tasks/checklists", "/tasks/projects", "/team",
  "/team/recognition",
];
const h = "/homeconnect/asante-family";
const c = "/c/alder";
const ROUTES: Route[] = [
  { path: "/business", as: "hassan" },
  { path: "/business/new", as: "hassan" },
  ...BIZ.map((s) => ({ path: `${b}${s}`, as: "hassan" as Who })),
  { path: "/business/swift-coaches/transport", as: "yusra" },
  { as: "hassan", find: { from: `${b}/bookings/jobs`, match: /\/bookings\/jobs\/[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/clients`, match: /\/clients\/(?!appointments|follow-ups|inquiries)[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/finance`, match: /\/finance\/invoices\/[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/finance/quotes`, match: /\/finance\/quotes\/[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/marketplace`, match: /\/marketplace\/requests\/[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/tasks/projects`, match: /\/tasks\/projects\/[^/?#]+$/ } },
  { as: "hassan", find: { from: `${b}/team`, match: /\/team\/(?!recognition)[^/?#]+$/ } },
  // Camp marketplace, integrations (grants), notifications
  ...["/marketplace", "/marketplace/grants", "/marketplace/staff-directory", "/marketplace/staff", "/marketplace/moderation", "/notifications", "/notifications/admin", "/account/notifications"].map((s) => ({ path: `${c}${s}`, as: "admin" as Who })),
  { path: `${c}/marketplace`, as: "noor" },
  { as: "samir", find: { from: `${c}/marketplace?tab=requests`, match: /\/marketplace\/requests\/[^/?#]+$/ } },
  { as: "noor", find: { from: `${c}/marketplace`, match: /\/marketplace\/providers\/[^/?#]+$/ } },
  { as: "admin", find: { from: `${c}/marketplace/staff`, match: /\/marketplace\/lst_[^/?#]+$/ } },
  // Household
  ...["/services", "/integrations", "/notifications", "/notifications/settings", "/notifications/admin"].map((s) => ({ path: `${h}${s}`, as: "adjoa" as Who })),
  { as: "adjoa", find: { from: `${h}/services`, match: /\/services\/providers\/[^/?#]+$/ } },
  { as: "adjoa", find: { from: `${h}/services?tab=requests`, match: /\/services\/requests\/[^/?#]+$/ } },
  // Public
  { path: "/directory/harbor-pine", as: "anon" },
  { path: "/help/notifications", as: "anon" },
  { path: "/mfa", as: "priyanka" },
];

/** Wrong role or other tenant: the denied state, not data. */
const DENIED: Route[] = [
  { path: `${c}/directory`, as: "hassan" },
  { path: "/homeconnect/varga-family", as: "hassan" },
  { path: "/business/harbor-pine/settings/billing", as: "ama" },
  { path: "/business/swift-coaches/transport", as: "hassan" },
  { path: "/business/harbor-pine", as: "adjoa" },
  { path: "/homeconnect/varga-family/notifications", as: "adjoa" },
  { path: `${c}/notifications/admin`, as: "noor" },
];

const BAD_TEXT = /isn't available yet|\bundefined\b|\bNaN\b|\[object Object\]/;
const ERROR_TEXT = /Application error|This page couldn.t load|Unhandled Runtime Error|We couldn't load/;
const DENIED_TEXT = /can't open|don't have access|not available|isn't available|permission|Sign in|can't find/i;
const VIEWPORTS = { w390: { width: 390, height: 844 }, w1280: { width: 1280, height: 800 } } as const;
const checkedLinks = new Set<string>();
test.setTimeout(120_000);

async function signIn(context: BrowserContext, baseURL: string, as: Who) {
  const id = P[as];
  if (!id) return;
  await context.addCookies([{ name: "cm_session", value: `mock.${id}`, domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
}
async function settle(page: Page) {
  await page.locator("h1").first().waitFor({ timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(400);
}
function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    const t = m.text();
    if (/Failed to load resource.*(401|403|404)/.test(t)) return; // denied pages answer 403/404 on purpose
    if (m.type() === "error" || /hydrat/i.test(t)) errors.push((t.split("\n")[0] ?? "").slice(0, 160));
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${(e.message.split("\n")[0] ?? "").slice(0, 160)}`));
  return errors;
}
async function resolvePath(page: Page, r: Route) {
  if (!r.find) return r.path!;
  await page.goto(r.find.from);
  await settle(page);
  const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
  return hrefs.find((x) => r.find!.match.test(x));
}

test.describe.configure({ mode: "parallel" });
test.use({ screenshot: "off", trace: "off" });

for (const [vp, size] of Object.entries(VIEWPORTS)) {
  for (const r of ROUTES) {
    const name = r.path ?? `${r.find!.from} → ${r.find!.match}`;
    test(`${vp} ${name} as ${r.as}`, async ({ browser, baseURL }, info) => {
      test.skip(info.project.name !== "w1280", "viewports are set per test");
      const context = await browser.newContext({ viewport: size, timezoneId: "Asia/Dubai", locale: "en-GB" });
      await signIn(context, baseURL!, r.as);
      const page = await context.newPage();
      const errors = watchConsole(page);
      const issues: string[] = [];
      const path = await resolvePath(page, r);
      if (!path) issues.push("no matching link found");
      else {
        const res = await page.goto(path);
        await settle(page);
        if ((res?.status() ?? 0) >= 400) issues.push(`HTTP ${res?.status()}`);
        const d = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          h1: document.querySelectorAll("h1").length,
          text: document.body.innerText,
          overlay: Boolean(document.querySelector("nextjs-portal")),
          links: Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]")).map((a) => a.href).filter((x) => x.startsWith(location.origin) && !x.includes("/api/")),
        }));
        if (d.overlay) issues.push("Next.js overlay");
        if (ERROR_TEXT.test(d.text)) issues.push(`error state: ${d.text.match(ERROR_TEXT)![0]}`);
        if (BAD_TEXT.test(d.text)) issues.push(`bad text: ${d.text.match(BAD_TEXT)![0]}`);
        if (d.overflow) issues.push("horizontal overflow");
        if (d.h1 !== 1) issues.push(`${d.h1} h1 elements`);
        const axe = await new AxeBuilder({ page }).analyze();
        for (const v of axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical"))
          issues.push(`axe ${v.id} (${v.nodes.length}): ${String(v.nodes[0]?.target)}`.slice(0, 160));
        for (const link of new Set(d.links)) {
          const u = new URL(link);
          u.hash = "";
          const key = `${r.as}:${u.pathname}`;
          if (checkedLinks.has(key) || /\/(logout|sign-out)/.test(u.pathname)) continue;
          checkedLinks.add(key);
          // Marketplace listing pages (lst_*) are slow to render while the crawl runs 4 workers: allow them longer.
          const lr = await context.request.get(u.toString(), { maxRedirects: 5, timeout: /\/marketplace\/lst_/.test(u.pathname) ? 90_000 : 30_000 }).catch(() => null);
          if (!lr || lr.status() >= 400) issues.push(`broken link ${u.pathname} (${lr?.status() ?? "no response"})`);
        }
      }
      for (const e of errors) issues.push(`console: ${e}`);
      await context.close();
      expect(issues, `${vp} ${path ?? name}\n  ${issues.join("\n  ")}`).toEqual([]);
    });
  }
  for (const r of DENIED) {
    test(`${vp} denied ${r.path} as ${r.as}`, async ({ browser, baseURL }, info) => {
      test.skip(info.project.name !== "w1280", "viewports are set per test");
      const context = await browser.newContext({ viewport: size });
      await signIn(context, baseURL!, r.as);
      const page = await context.newPage();
      await page.goto(r.path!);
      await settle(page);
      const text = await page.locator("body").innerText();
      await context.close();
      expect(DENIED_TEXT.test(text), `${vp} ${r.path} as ${r.as}: no denied state`).toBe(true);
    });
  }
}
