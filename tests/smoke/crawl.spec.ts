import AxeBuilder from "@axe-core/playwright";
import { appendFileSync, mkdirSync } from "node:fs";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// Smoke crawl: every README route × the account it needs, at 390×844 and 1280×800.
// Prints nothing on success; every issue is one line in test-results/smoke/issues.txt and in the failure message.
// Mock mode only: sessions are the mock token `mock.<personId>` in the session cookie.

const ISSUES = "test-results/smoke/issues.txt";
mkdirSync("test-results/smoke", { recursive: true });

const A = {
  anon: null,
  resident: "u_noor",
  guardian: "u_noor",
  volunteerA: "u_karim",
  chair: "u_marta",
  financeOfficer: "u_daniel",
  admin: "u_aiko",
  busCoord: "u_lucas",
  staff: "u_rosa",
  crew: "u_ravi",
  socialCoord: "u_samir",
  enterpriseOperator: "u_operator",
  platformOps: "u_plt_ops",
  firstSignIn: "u_yusuf",
  newAdmin: "u_leila",
  outsider: "u_ama", // Birch Hollow resident
  residentNoBus: "u_priya",
} as const;
type Account = keyof typeof A;

/** `find` discovers a dynamic id: open `from`, take the first link whose path matches. */
type Route = { code: string; path?: string; as: Account; find?: { from: string; match: RegExp } };

const c = "/c/alder";
const ROUTES: Route[] = [
  // Auth, onboarding, system
  { code: "AUTH-01", path: "/login", as: "anon" },
  { code: "AUTH-02", path: "/forgot-password", as: "anon" },
  { code: "AUTH-03", path: "/reset-password?token=reset-valid-3h8k", as: "anon" },
  { code: "AUTH-04", path: "/invite/inv-resident-8k2p", as: "anon" },
  { code: "AUTH-05", path: "/join", as: "anon" },
  { code: "AUTH-06", path: "/register", as: "anon" },
  { code: "AUTH-07", path: "/verify", as: "anon" },
  { code: "AUTH-08", path: "/communities", as: "resident" },
  { code: "SET-01", path: "/setup/organization", as: "newAdmin" },
  ...["brand", "structure", "invite", "publish"].map((s, i) => ({ code: `SET-0${i + 2}`, path: `${c}/setup/${s}`, as: "admin" as Account })),
  ...["household", "privacy", "interests", "checklist"].map((s, i) => ({ code: `ONB-0${i + 1}`, path: `${c}/welcome/${s}`, as: "firstSignIn" as Account })),
  { code: "SYS-01", path: "/offline", as: "anon" },
  { code: "MNT-08", path: "/m/verify-sam", as: "anon" },
  // Home, explore, account
  { code: "HOME-01", path: `${c}/home`, as: "resident" },
  { code: "HOME-02", path: `${c}/notices/ntc_water`, as: "resident" },
  { code: "EXP-01", path: `${c}/explore`, as: "resident" },
  { code: "CAL-01", path: `${c}/calendar`, as: "resident" },
  { code: "NTF-01", path: `${c}/notifications`, as: "resident" },
  ...["", "/privacy", "/interests", "/notifications", "/household", "/security", "/communities"].map((s, i) => ({
    code: `ACC-0${i + 1}`,
    path: `${c}/account${s}`,
    as: "resident" as Account,
  })),
  { code: "GDE-01", path: `${c}/guide`, as: "resident" },
  { code: "GDE-02", path: `${c}/guide/welcome-and-arrival`, as: "resident" },
  { code: "MAP-01", path: `${c}/map`, as: "resident" },
  { code: "DIR-01", path: `${c}/directory`, as: "resident" },
  { code: "DIR-02", path: `${c}/directory/households`, as: "resident" },
  { code: "DIR-03", path: `${c}/directory/groups`, as: "resident" },
  { code: "DIR-04", as: "resident", find: { from: `${c}/directory`, match: /\/directory\/people\/[^/?#]+$/ } },
  { code: "DIR-05", path: `${c}/directory/households/hh_214`, as: "resident" },
  { code: "WAL-01", path: `${c}/wall`, as: "resident" },
  { code: "WAL-02", path: `${c}/wall/post_1`, as: "resident" },
  { code: "WAL-03", path: `${c}/admin/moderation`, as: "admin" },
  // Committees
  { code: "COM-01", path: `${c}/committees`, as: "chair" },
  { code: "COM-02", path: `${c}/committees/new`, as: "admin" },
  ...["", "/edit", "/members", "/projects", "/meetings", "/volunteers", "/reports", "/documents"].map((s, i) => ({
    code: `COM-${String([3, 4, 5, 6, 8, 10, 11, 12][i]).padStart(2, "0")}`,
    path: `${c}/committees/cmt_social${s}`,
    as: "financeOfficer" as Account, // Daniel chairs Social
  })),
  { code: "COM-07", path: `${c}/committees/cmt_social/projects/prj_fair`, as: "financeOfficer" },
  { code: "COM-09", path: `${c}/committees/cmt_social/meetings/mtg_social_next`, as: "financeOfficer" },
  // Events
  { code: "EVT-01", path: `${c}/events`, as: "resident" },
  { code: "EVT-02", path: `${c}/events/new`, as: "financeOfficer" },
  { code: "EVT-03", path: `${c}/events/evt_spring_fair`, as: "resident" },
  ...["edit", "approval", "check-in", "attendees"].map((s, i) => ({ code: `EVT-0${i + 4}`, path: `${c}/events/evt_spring_fair/${s}`, as: "admin" as Account })),
  { code: "EVT-08", as: "resident", find: { from: `${c}/events/evt_spring_fair`, match: /\/tickets\/[^/?#]+$/ } },
  // Finance
  ...["", "/approvals", "/requests/new", "/receipts", "/allocations", "/expenses", "/reimbursements", "/audit", "/reports", "/settings"].map((s, i) => ({
    code: `FIN-${String([1, 2, 4, 5, 6, 7, 9, 10, 11, 12][i]).padStart(2, "0")}`,
    path: `${c}/finance${s}`,
    as: "financeOfficer" as Account,
  })),
  { code: "FIN-03", as: "financeOfficer", find: { from: `${c}/finance/approvals`, match: /\/finance\/requests\/(?!new)[^/?#]+$/ } },
  { code: "FIN-08", path: `${c}/finance/expenses/exp_2`, as: "financeOfficer" },
  // Messages, groups
  { code: "MSG-01", path: `${c}/messages`, as: "resident" },
  { code: "MSG-02", as: "resident", find: { from: `${c}/messages`, match: /\/messages\/(?!new|channels)[^/?#]+$/ } },
  { code: "MSG-03", path: `${c}/messages/new`, as: "resident" },
  { code: "MSG-04", path: `${c}/messages/channels`, as: "resident" },
  { code: "GRP-01", path: `${c}/groups`, as: "resident" },
  { code: "GRP-02", path: `${c}/groups/new`, as: "resident" },
  ...["", "/plan", "/media", "/settings"].map((s, i) => ({ code: `GRP-0${i + 3}`, path: `${c}/groups/grp_runners${s}`, as: "admin" as Account })),
  { code: "GRP-07", path: `${c}/groups/join/RUN6K2`, as: "residentNoBus" },
  // Facilities, school, documents, rewards, marketplace, feedback
  { code: "FAC-01", path: `${c}/facilities`, as: "resident" },
  { code: "FAC-02", path: `${c}/facilities/fac_pool`, as: "resident" },
  { code: "FAC-03", path: `${c}/facilities/bookings`, as: "resident" },
  { code: "FAC-04", path: `${c}/facilities/manage`, as: "admin" },
  { code: "FAC-05", path: `${c}/facilities/manage?tab=facilities&facility=fac_pool`, as: "admin" },
  { code: "SCH-01", path: `${c}/school`, as: "resident" },
  { code: "SCH-02", path: `${c}/school/notices/sn_term_dates`, as: "resident" },
  { code: "DOC-01", path: `${c}/documents`, as: "resident" },
  { code: "DOC-02", path: `${c}/documents/folders/fld_handbook`, as: "resident" },
  { code: "DOC-03", path: `${c}/documents/files/doc_terms`, as: "resident" },
  { code: "RWD-01", path: `${c}/rewards`, as: "resident" },
  { code: "MKT-01", path: `${c}/marketplace`, as: "resident" },
  { code: "MKT-02", as: "resident", find: { from: `${c}/marketplace`, match: /\/marketplace\/(?!staff-directory)[^/?#]+$/ } },
  { code: "MKT-03", path: `${c}/marketplace/staff-directory`, as: "resident" },
  { code: "FBK-01", path: `${c}/feedback`, as: "resident" },
  { code: "FBK-02", as: "resident", find: { from: `${c}/feedback`, match: /\/feedback\/ideas\/[^/?#]+$/ } },
  { code: "FBK-03", as: "resident", find: { from: `${c}/feedback?tab=surveys`, match: /\/feedback\/surveys\/[^/?#]+$/ } },
  { code: "FBK-04", path: `${c}/feedback/manage`, as: "admin" },
  // Bus
  { code: "BUS-01", path: `${c}/bus`, as: "guardian" },
  { code: "BUS-02", path: `${c}/bus/enroll`, as: "guardian" },
  { code: "BUS-03", path: `${c}/bus/enrollment/change`, as: "guardian" },
  { code: "BUS-04", path: `${c}/bus/duty`, as: "volunteerA" },
  { code: "BUS-05", as: "volunteerA", find: { from: `${c}/bus/duty`, match: /\/bus\/shifts\/[^/?#]+$/ } },
  { code: "BUS-06", as: "busCoord", find: { from: `${c}/bus/coordinator`, match: /\/bus\/manifest\/[^/]+\/[^/]+\/[^/?#]+$/ } },
  { code: "BUS-07", path: `${c}/bus/live/bus_2`, as: "guardian" },
  { code: "BUS-08", path: `${c}/bus/channel/bus_2`, as: "guardian" },
  ...["", "/term", "/rules", "/routes", "/release", "/roster", "/approvals", "/notices"].map((s, i) => ({
    code: `BUS-${String(9 + i).padStart(2, "0")}`,
    path: `${c}/bus/coordinator${s}`,
    as: "busCoord" as Account,
  })),
  // HomeConnect, staff, maintenance
  { code: "HCL-01", path: `${c}/home-connect`, as: "resident" },
  { code: "HCL-02", as: "resident", find: { from: `${c}/home-connect`, match: /\/home-connect\/people\/[^/?#]+$/ } },
  { code: "HCL-03", path: `${c}/home-connect/staff/new`, as: "resident" },
  { code: "HCL-04", path: `${c}/home-connect/tasks`, as: "resident" },
  { code: "HCL-05", as: "resident", find: { from: `${c}/home-connect/tasks`, match: /\/home-connect\/tasks\/[^/?#]+$/ } },
  ...["checklists", "groceries", "meals", "attendance", "recognition"].map((s, i) => ({ code: `HCL-${String(6 + i).padStart(2, "0")}`, path: `${c}/home-connect/${s}`, as: "resident" as Account })),
  ...["", "/calendar", "/groceries", "/leave", "/tasks", "/recognition"].map((s, i) => ({ code: `STF-0${i + 1}`, path: `${c}/staff${s}`, as: "staff" as Account })),
  { code: "MNT-01", path: `${c}/maintenance`, as: "resident" },
  { code: "MNT-02", path: `${c}/maintenance/new`, as: "resident" },
  { code: "MNT-03", path: `${c}/maintenance/mnt_1043`, as: "admin" },
  { code: "MNT-04", path: `${c}/maintenance/console`, as: "admin" },
  { code: "MNT-05", path: `${c}/crew`, as: "crew" },
  { code: "MNT-06", path: `${c}/admin/maintenance-routing`, as: "admin" },
  { code: "MNT-07", path: `${c}/maintenance/reports`, as: "admin" },
  // Assistant, coordinator, admin, billing
  { code: "AI-01", path: `${c}/assistant`, as: "resident" },
  { code: "AI-02", path: `${c}/assistant/camp-guide`, as: "resident" },
  { code: "COO-01", path: `${c}/coordinator`, as: "socialCoord" },
  { code: "COO-02", path: `${c}/coordinator/dlg_samir_social`, as: "socialCoord" },
  ...[
    "",
    "/users",
    "/invitations",
    "/residents",
    "/residents/import",
    "/residents/corrections",
    "/branding",
    "/content",
    "/map",
    "/committees",
    "/policies",
    "/permissions",
    "/delegations",
    "/delegations/new",
  ].map((s, i) => ({ code: `ADM-${String(i + 1).padStart(2, "0")}`, path: `${c}/admin${s}`, as: "admin" as Account })),
  { code: "ADM-15", path: `${c}/admin/delegations/dlg_samir_social`, as: "admin" },
  ...["staff-verification", "ai-sources", "exports", "audit", "security", "settings"].map((s, i) => ({ code: `ADM-${16 + i}`, path: `${c}/admin/${s}`, as: "admin" as Account })),
  { code: "ADM-24", path: "/c/fir/admin/consolidated", as: "enterpriseOperator" },
  { code: "BIL-01", path: `${c}/admin/billing`, as: "admin" },
  { code: "BIL-02", path: `${c}/admin/billing/plans`, as: "admin" },
  { code: "BIL-03", path: `${c}/admin/billing/invoices`, as: "admin" },
  // Platform
  ...["", "/tenants", "/plans", "/invoices", "/support"].map((s, i) => ({ code: `PLT-0${[1, 2, 4, 5, 6][i]}`, path: `/platform${s}`, as: "platformOps" as Account })),
  { code: "PLT-03", as: "platformOps", find: { from: "/platform/tenants", match: /\/platform\/tenants\/[^/?#]+$/ } },
];

/** Wrong role or outsider: must get the denied state, not data. */
const DENIED: Route[] = [
  { code: "deny:finance", path: `${c}/finance/approvals`, as: "residentNoBus" },
  { code: "deny:admin", path: `${c}/admin/users`, as: "resident" },
  { code: "deny:household", path: `${c}/directory/households/hh_214`, as: "outsider" },
  { code: "deny:bus-coord", path: `${c}/bus/coordinator/roster`, as: "residentNoBus" },
  { code: "deny:private-group", path: `${c}/groups/grp_book`, as: "outsider" },
  { code: "deny:other-camp", path: `${c}/home`, as: "outsider" },
  { code: "deny:platform", path: "/platform/tenants", as: "admin" },
];

const BAD_TEXT = /isn't available yet|lorem ipsum|\bundefined\b|\bNaN\b|\[object Object\]/i;
const ERROR_TEXT = /We couldn't load|Application error|This page couldn.t load|We can't find that page/;
const DENIED_TEXT = /You can't open this page|You don't have access|isn't available|Ask your camp admin|not available on your plan|Sign in/i;

test.setTimeout(90_000);

const VIEWPORTS = { w390: { width: 390, height: 844 }, w1280: { width: 1280, height: 800 } } as const;

/** One check per unique internal link, per worker (workers don't share memory). */
const checkedLinks = new Set<string>();

/** The app keeps a realtime connection open, so wait for the h1 instead of network idle. */
async function settle(page: Page) {
  await page.locator("h1").first().waitFor({ timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(500);
}

async function signIn(context: BrowserContext, baseURL: string, as: Account) {
  const person = A[as];
  if (!person) return;
  const url = new URL(baseURL);
  await context.addCookies([{ name: "cm_session", value: `mock.${person}`, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
}

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" || /unique "key"|hydrat/i.test(t)) errors.push((t.split("\n")[0] ?? "").slice(0, 160));
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${(e.message.split("\n")[0] ?? "").slice(0, 160)}`));
  return errors;
}

/** Layout checks run in the page: overflow, h1s, small targets, clipped text, logo. */
async function pageChecks(page: Page) {
  return page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0;
    };
    const label = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}[${(el.getAttribute("aria-label") ?? (el as HTMLElement).innerText ?? "").trim().slice(0, 30)}]`;
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const h1 = document.querySelectorAll("h1").length;
    const small: string[] = [];
    document.querySelectorAll("a[href], button, [role=button], [role=tab], [role=checkbox], [role=switch], input:not([type=hidden]), select, textarea").forEach((el) => {
      if (!visible(el)) return;
      const s = getComputedStyle(el);
      if (el.tagName === "A" && s.display === "inline") return; // inline text links are exempt (WCAG 2.5.8)
      if (el.closest("[data-slot=sidebar]") && window.innerWidth < 768) return;
      const r = el.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) small.push(label(el));
    });
    const clipped: string[] = [];
    document.querySelectorAll("body *").forEach((el) => {
      if (!(el instanceof HTMLElement) || !visible(el) || el.children.length > 2) return;
      const text = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!text) return;
      const s = getComputedStyle(el);
      if (s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" || el.closest(".sr-only,[data-slot=scroll-area-viewport]")) return;
      const clipsX = ["hidden", "clip"].includes(s.overflowX) && el.scrollWidth > el.clientWidth + 2;
      if (clipsX) clipped.push(label(el));
    });
    const logos = Array.from(document.querySelectorAll("img[src*='/brand/collabmint']")).filter(visible);
    const logoCut = logos.some((img) => {
      const r = img.getBoundingClientRect();
      return r.right > window.innerWidth + 1 || r.left < -1 || (img as HTMLImageElement).naturalWidth === 0;
    });
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
      .map((a) => a.href)
      .filter((h) => h.startsWith(location.origin) && !h.includes("/api/"));
    const text = document.body.innerText;
    return { overflow, h1, small, clipped, logos: logos.length, logoCut, links, text };
  });
}

async function crawl(page: Page, route: Route, viewport: keyof typeof VIEWPORTS, baseURL: string) {
  const issues: string[] = [];
  const errors = watchConsole(page);
  let path = route.path;
  if (route.find) {
    await page.goto(route.find.from);
    await settle(page);
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    path = hrefs.find((h) => route.find!.match.test(h));
    if (!path) return [`not tested: no link matching ${route.find.match} on ${route.find.from}`];
  }
  const res = await page.goto(path!);
  await settle(page);
  const status = res?.status() ?? 0;
  if (status >= 400) issues.push(`HTTP ${status}`);
  const r = await pageChecks(page);
  if (ERROR_TEXT.test(r.text)) issues.push(`error state: "${r.text.match(ERROR_TEXT)![0]}"`);
  if (BAD_TEXT.test(r.text)) issues.push(`bad text: "${r.text.match(BAD_TEXT)![0]}"`);
  if (r.overflow) issues.push("horizontal overflow");
  if (r.h1 !== 1) issues.push(`${r.h1} h1 elements`);
  if (viewport === "w390" && r.small.length) issues.push(`${r.small.length} small targets (e.g. ${r.small.slice(0, 3).join(", ")})`);
  if (r.clipped.length) issues.push(`${r.clipped.length} clipped text (e.g. ${r.clipped.slice(0, 2).join(", ")})`);
  if (path!.startsWith("/c/") && !path!.includes("/welcome/") && !path!.includes("/setup/") && r.logos === 0 && !DENIED.includes(route))
    issues.push("CollabMint logo not visible");
  if (r.logoCut) issues.push("CollabMint logo cut off");
  for (const link of new Set(r.links)) {
    const key = `${route.as}|${link}`;
    if (checkedLinks.has(key)) continue;
    checkedLinks.add(key);
    const lr = await page.request.get(link, { maxRedirects: 5, timeout: 20_000 }).catch(() => null);
    if (!lr || lr.status() >= 400) issues.push(`broken link ${new URL(link).pathname}${new URL(link).search} (${lr?.status() ?? "no response"})`);
  }
  const axe = await new AxeBuilder({ page }).analyze();
  for (const v of axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")) issues.push(`axe ${v.id} ×${v.nodes.length}`);
  issues.push(...errors.map((e) => `console: ${e}`));
  void baseURL;
  return issues;
}

function record(route: Route, viewport: string, issues: string[]) {
  if (issues.length) appendFileSync(ISSUES, issues.map((i) => `${route.code}\t${viewport}\t${route.as}\t${i}\n`).join(""));
}

for (const [vp, size] of Object.entries(VIEWPORTS) as [keyof typeof VIEWPORTS, { width: number; height: number }][]) {
  test.describe(`crawl ${vp}`, () => {
    test.use({ viewport: size, isMobile: vp === "w390", hasTouch: vp === "w390" });

    for (const route of ROUTES) {
      test(`${route.code} ${vp} @crawl`, async ({ page, context, baseURL }, info) => {
        test.skip(info.project.name !== "w1280", "the crawl sets its own viewports; run it once");
        await signIn(context, baseURL!, route.as);
        const issues = await crawl(page, route, vp, baseURL!);
        record(route, vp, issues);
        expect(issues, issues.join("\n")).toEqual([]);
      });
    }

    for (const route of DENIED) {
      test(`${route.code} ${vp} @crawl`, async ({ page, context, baseURL }, info) => {
        test.skip(info.project.name !== "w1280", "run once");
        await signIn(context, baseURL!, route.as);
        await page.goto(route.path!);
        await settle(page);
        const text = await page.locator("main, body").first().innerText();
        const issues = DENIED_TEXT.test(text) || /\/login/.test(page.url()) ? [] : [`not denied (landed on ${new URL(page.url()).pathname})`];
        record(route, vp, issues);
        expect(issues, issues.join("\n")).toEqual([]);
      });
    }
  });
}
