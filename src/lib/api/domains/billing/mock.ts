// Billing mock (BIL-01…03). The provider's hosted pages are simulated by /provider/checkout (a demo page outside
// the app shell); it calls completePortal, as the provider's webhook would. Upgrades change the camp's plan at
// once, so PlanGate and navigation follow after the refresh; downgrades wait for the period end.

import "server-only";
import type { Session } from "../../contract";
import { conflict, notFound, problem, validation } from "../../errors";
import { defineDomainStore, delay } from "../../mock/core";
import { overrides } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import { BILLING_CURRENCY, coupons, planCatalog, subscriptions, type SeedSubscription } from "@/demo-data/billing";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { featurePlan, featuresForPlan, type FeatureKey, type PlanKey } from "@/lib/entitlements/plans";
import { adminWho, recordAudit } from "../admin/mock-shared";
import type { BillingApi } from "./contract";
import type { BillingInterval, ChangePreview, Invoice, Subscription, UsageItem } from "./types";

const DAY = 86_400_000;
const ORDER: PlanKey[] = ["starter", "plus", "premium", "enterprise"];
const money = (amountMinor: number) => ({ amountMinor, currency: BILLING_CURRENCY });
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type StoredSub = Omit<SeedSubscription, "renewsDay" | "trialEndsDay" | "scheduled" | "coupon"> & {
  renewsOn?: string;
  trialEndsOn?: string;
  coupon?: { code: string; percentOff: number; endsOn?: string };
  scheduled?: { plan: PlanKey; interval: BillingInterval; effectiveOn: string };
  version: number;
};

function build() {
  const now = Date.now();
  const subs = new Map<string, StoredSub>();
  for (const s of subscriptions) {
    const { renewsDay, trialEndsDay, scheduled, coupon, ...rest } = s;
    subs.set(s.campId, {
      ...structuredClone(rest),
      renewsOn: renewsDay !== undefined ? dateOf(now + renewsDay * DAY) : undefined,
      trialEndsOn: trialEndsDay !== undefined ? dateOf(now + trialEndsDay * DAY) : undefined,
      coupon: coupon ? { code: coupon.code, percentOff: coupon.percentOff, endsOn: coupon.endsDay !== undefined ? dateOf(now + coupon.endsDay * DAY) : undefined } : undefined,
      scheduled: scheduled ? { plan: scheduled.plan, interval: scheduled.interval, effectiveOn: dateOf(now + scheduled.day * DAY) } : undefined,
      version: 1,
    });
  }
  // Invoices: one per past period. Alder has 14 monthly invoices; Birch's latest failed.
  const invoices: (Invoice & { campId: string })[] = [];
  const add = (campId: string, count: number, interval: BillingInterval, plan: PlanKey, failLatest = false, percentOff = 0) => {
    const cat = planCatalog.find((p) => p.key === plan)!;
    const base = interval === "monthly" ? cat.monthlyMinor : cat.annualMinor;
    for (let i = 0; i < count; i++) {
      const to = now - i * (interval === "monthly" ? 30 : 365) * DAY - 2 * DAY;
      const from = to - (interval === "monthly" ? 30 : 365) * DAY;
      const n = count - i;
      invoices.push({
        id: `inv_${campId.slice(5)}_${n}`,
        campId,
        number: `CM-${campId.slice(5, 8).toUpperCase()}-${String(1000 + n)}`,
        issuedOn: dateOf(to),
        periodFrom: dateOf(from),
        periodTo: dateOf(to),
        amount: money(Math.round(base * (1 - percentOff / 100))),
        status: failLatest && i === 0 ? "failed" : "paid",
        pdfUrl: "/mock/admin/invoice-sample.pdf",
        description: `${plan[0]!.toUpperCase()}${plan.slice(1)} plan, ${interval}`,
      });
    }
  };
  add("camp_alder", 14, "monthly", "plus");
  add("camp_birch", 6, "monthly", "plus", true);
  add("camp_dune", 1, "annual", "starter");
  add("camp_elm", 2, "annual", "premium", false, 20);
  return { subs, invoices, portal: new Map<string, { campId: string; purpose: string; plan?: { plan: PlanKey; interval: BillingInterval } }>(), seq: 0 };
}

export const billingDb = defineDomainStore("billing", build);

function subOf(campId: string) {
  const s = billingDb().subs.get(campId);
  if (!s) throw notFound();
  return s;
}
const campOf = (campId: string) => store().camps.find((c) => c.id === campId)!;
const catalogOf = (plan: PlanKey) => planCatalog.find((p) => p.key === plan)!;
const priceOf = (plan: PlanKey, interval: BillingInterval) => (interval === "monthly" ? catalogOf(plan).monthlyMinor : catalogOf(plan).annualMinor);

function toSubscription(campId: string): Subscription {
  const s = subOf(campId);
  const camp = campOf(campId);
  const st = overrides().campStatus.get(campId);
  const ov = overrides().entitlements.get(campId) ?? new Map<FeatureKey, { enabled: boolean; reason: string; expiresAt?: string }>();
  const planSet = new Set(featuresForPlan(camp.plan));
  const discount = s.coupon ? s.coupon.percentOff : 0;
  return {
    plan: camp.plan,
    status: st?.status === "grace" ? "grace" : st?.status === "suspended" ? "suspended" : s.status,
    interval: s.interval,
    price: money(Math.round(priceOf(camp.plan, s.interval) * (1 - discount / 100))),
    renewsOn: s.renewsOn,
    trialEndsOn: s.trialEndsOn,
    graceEndsAt: st?.graceEndsAt,
    autoRenew: s.autoRenew,
    coupon: s.coupon,
    paymentMethod: s.card,
    scheduledChange: s.scheduled,
    entitlements: (Object.keys(featurePlan) as FeatureKey[]).map((key) => {
      const o = ov.get(key);
      const included = o && (!o.expiresAt || Date.parse(o.expiresAt) > Date.now()) ? o.enabled : planSet.has(key);
      return { key, label: featureLabels[key], included, plan: featurePlan[key], override: !!o };
    }),
    version: s.version,
  };
}

function usage(campId: string): UsageItem[] {
  const s = subOf(campId);
  const c = catalogOf(campOf(campId).plan);
  return [
    { key: "residents", label: "Active residents", used: s.usage.residents, limit: c.residents, unit: "" },
    { key: "storage", label: "File storage", used: s.usage.storageGb, limit: c.storageGb, unit: "GB" },
    { key: "ai", label: "Connect AI questions this month", used: s.usage.aiQuestions, limit: c.aiQuestions || null, unit: "" },
    { key: "admins", label: "Camp admins", used: s.usage.admins, limit: c.admins, unit: "" },
  ];
}

function preview(campId: string, plan: PlanKey, interval: BillingInterval): ChangePreview {
  const camp = campOf(campId);
  const s = subOf(campId);
  const from = ORDER.indexOf(camp.plan);
  const to = ORDER.indexOf(plan);
  const direction: ChangePreview["direction"] = to > from ? "upgrade" : to < from ? "downgrade" : "interval";
  const oldF = new Set(featuresForPlan(camp.plan));
  const newF = new Set(featuresForPlan(plan));
  const cat = catalogOf(plan);
  const overLimits: ChangePreview["overLimits"] = [];
  if (cat.residents !== null && s.usage.residents > cat.residents) overLimits.push({ label: "Active residents", used: s.usage.residents, limit: cat.residents, unit: "" });
  if (s.usage.storageGb > cat.storageGb) overLimits.push({ label: "File storage", used: s.usage.storageGb, limit: cat.storageGb, unit: "GB" });
  if (s.usage.admins > cat.admins) overLimits.push({ label: "Camp admins", used: s.usage.admins, limit: cat.admins, unit: "" });
  const residentsOver = overLimits.some((o) => o.label === "Active residents");
  const discount = s.coupon ? s.coupon.percentOff : 0;
  const renew = s.renewsOn ? Date.parse(s.renewsOn) : Date.now() + 30 * DAY;
  const periodDays = s.interval === "monthly" ? 30 : 365;
  const left = Math.max(0, Math.min(1, (renew - Date.now()) / (periodDays * DAY)));
  const now = direction === "upgrade" || s.status === "trialing";
  const dueNow = now && s.status !== "trialing" ? Math.max(0, Math.round((priceOf(plan, s.interval) - priceOf(camp.plan, s.interval)) * left * (1 - discount / 100))) : 0;
  const couponOk = !s.coupon || !coupons[s.coupon.code]?.plans || coupons[s.coupon.code]!.plans!.includes(plan);
  return {
    plan,
    interval,
    direction,
    effective: now ? "now" : "period_end",
    effectiveOn: now ? dateOf(Date.now()) : (s.renewsOn ?? dateOf(renew)),
    dueNow: money(dueNow),
    nextInvoice: money(Math.round(priceOf(plan, interval) * (1 - (couponOk ? discount : 0) / 100))),
    gained: [...newF].filter((f) => !oldF.has(f)).map((key) => ({ key, label: featureLabels[key] })),
    lost: [...oldF].filter((f) => !newF.has(f)).map((key) => ({ key, label: featureLabels[key] })),
    overLimits,
    blocked: residentsOver ? `You have ${s.usage.residents} active residents and ${cat.key[0]!.toUpperCase()}${cat.key.slice(1)} allows ${cat.residents}. Deactivate residents first or choose a bigger plan.` : undefined,
    needsPaymentMethod: !s.card,
  };
}

function bumpAccess(campId: string) {
  for (const p of store().people.filter((x) => x.memberships.some((m) => m.campId === campId)))
    emit(campId, { topic: `user:${p.id}`, type: "access.changed", occurredAt: new Date().toISOString(), data: { reason: "plan_changed" } });
}

function applyPlan(campId: string, plan: PlanKey, interval: BillingInterval) {
  const s = subOf(campId);
  const camp = campOf(campId);
  camp.plan = plan;
  s.interval = interval;
  if (s.status === "trialing") {
    s.status = "active";
    s.trialEndsOn = undefined;
    s.renewsOn = dateOf(Date.now() + (interval === "monthly" ? 30 : 365) * DAY);
  }
  s.scheduled = undefined;
  s.version += 1;
  bumpAccess(campId);
}

function defineBillingAudit(campId: string, w: ReturnType<typeof adminWho>) {
  return (action: string, before?: Record<string, string>, after?: Record<string, string>) =>
    recordAudit(campId, { name: w.person.name, roleLabel: w.roleLabel }, { category: "billing", action, target: { type: "subscription", id: campId, label: "Subscription", href: "/admin/billing" }, before, after });
}

const who = (s: Session, campId: string) => adminWho(s, campId, "billing.manage", "Only camp admins can manage billing.");

export const billingMock: BillingApi = {
  async billingSummary(s, campId) {
    await delay();
    who(s, campId);
    const sub = toSubscription(campId);
    return {
      subscription: sub,
      usage: usage(campId),
      nextInvoice: sub.status === "cancelled" || !sub.autoRenew ? undefined : sub.scheduledChange ? money(priceOf(sub.scheduledChange.plan, sub.scheduledChange.interval)) : sub.price,
      recentInvoices: billingDb()
        .invoices.filter((i) => i.campId === campId)
        .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
        .slice(0, 3),
    };
  },

  async billingPlans(s, campId) {
    await delay();
    who(s, campId);
    const current = campOf(campId).plan;
    return planCatalog.map((p) => ({
      key: p.key,
      monthly: money(p.monthlyMinor),
      annual: money(p.annualMinor),
      summary: p.summary,
      limits: { residents: p.residents, storageGb: p.storageGb, aiQuestions: p.aiQuestions, admins: p.admins },
      features: featuresForPlan(p.key),
      current: p.key === current,
    }));
  },

  async previewPlanChange(s, campId, input) {
    await delay();
    who(s, campId);
    return preview(campId, input.plan, input.interval);
  },

  async changePlan(s, campId, input, version) {
    await delay();
    const w = who(s, campId);
    const sub = subOf(campId);
    if (sub.version !== version) throw conflict("version_mismatch", "The subscription changed meanwhile. Review the latest details.", toSubscription(campId));
    if (input.plan === campOf(campId).plan && input.interval === sub.interval) throw validation([{ field: "plan", code: "unchanged", message: "That's your current plan." }]);
    const p = preview(campId, input.plan, input.interval);
    if (p.blocked) throw conflict("over_limit", p.blocked, p);
    const audit = defineBillingAudit(campId, w);
    if (p.needsPaymentMethod) {
      const id = `bps_${++billingDb().seq}`;
      billingDb().portal.set(id, { campId, purpose: "checkout", plan: input });
      return { subscription: toSubscription(campId), redirectUrl: `/provider/checkout?session=${id}&camp=${campId}&return=${encodeURIComponent(`/c/${campOf(campId).slug}/admin/billing`)}` };
    }
    if (p.effective === "now") {
      const from = campOf(campId).plan;
      applyPlan(campId, input.plan, input.interval);
      if (p.dueNow.amountMinor > 0) {
        billingDb().invoices.unshift({
          id: `inv_${campId.slice(5)}_x${billingDb().seq++}`,
          campId,
          number: `CM-${campId.slice(5, 8).toUpperCase()}-P${billingDb().seq}`,
          issuedOn: dateOf(Date.now()),
          periodFrom: dateOf(Date.now()),
          periodTo: sub.renewsOn ?? dateOf(Date.now()),
          amount: p.dueNow,
          status: "paid",
          pdfUrl: "/mock/admin/invoice-sample.pdf",
          description: `Prorated upgrade to ${input.plan}`,
        });
      }
      audit("Changed plan", { plan: from }, { plan: input.plan, interval: input.interval });
    } else {
      sub.scheduled = { plan: input.plan, interval: input.interval, effectiveOn: p.effectiveOn };
      sub.version += 1;
      audit("Scheduled plan change", { plan: campOf(campId).plan }, { plan: input.plan, from: p.effectiveOn });
    }
    return { subscription: toSubscription(campId) };
  },

  async cancelScheduledChange(s, campId, version) {
    await delay();
    const w = who(s, campId);
    const sub = subOf(campId);
    if (sub.version !== version) throw conflict("version_mismatch", "The subscription changed meanwhile.", toSubscription(campId));
    if (!sub.scheduled) throw conflict("no_scheduled_change", "There's no scheduled change.", toSubscription(campId));
    sub.scheduled = undefined;
    sub.version += 1;
    defineBillingAudit(campId, w)("Cancelled scheduled plan change");
    return toSubscription(campId);
  },

  async setAutoRenew(s, campId, autoRenew, version) {
    await delay();
    const w = who(s, campId);
    const sub = subOf(campId);
    if (sub.version !== version) throw conflict("version_mismatch", "The subscription changed meanwhile.", toSubscription(campId));
    sub.autoRenew = autoRenew;
    sub.version += 1;
    defineBillingAudit(campId, w)(autoRenew ? "Turned on auto-renew" : "Turned off auto-renew");
    return toSubscription(campId);
  },

  async applyCoupon(s, campId, code) {
    await delay();
    const w = who(s, campId);
    const clean = code.trim().toUpperCase();
    const c = coupons[clean];
    if (!c) throw problem(422, "invalid_coupon", "Code not recognised", "Check the code and try again.");
    if (c.expired) throw problem(422, "coupon_expired", "Code expired", "This code has expired.");
    if (c.plans && !c.plans.includes(campOf(campId).plan)) throw problem(422, "coupon_not_applicable", "Not for this plan", "This code only applies to Premium and Enterprise.");
    const sub = subOf(campId);
    if (sub.coupon?.code === clean) throw conflict("coupon_applied", "This code is already applied.", null);
    sub.coupon = { code: clean, percentOff: c.percentOff, endsOn: c.months ? dateOf(Date.now() + c.months * 30 * DAY) : undefined };
    sub.version += 1;
    defineBillingAudit(campId, w)("Applied coupon", undefined, { code: clean });
    return toSubscription(campId);
  },

  async removeCoupon(s, campId) {
    await delay();
    const w = who(s, campId);
    const sub = subOf(campId);
    sub.coupon = undefined;
    sub.version += 1;
    defineBillingAudit(campId, w)("Removed coupon");
    return toSubscription(campId);
  },

  async invoices(s, campId, q) {
    await delay();
    who(s, campId);
    const all = billingDb()
      .invoices.filter((i) => i.campId === campId && (!q.status || i.status === q.status))
      .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
      .map((i): Invoice => ({ id: i.id, number: i.number, issuedOn: i.issuedOn, periodFrom: i.periodFrom, periodTo: i.periodTo, amount: i.amount, status: i.status, pdfUrl: i.pdfUrl, description: i.description }));
    const page = Math.max(1, q.page ?? 1);
    return { items: all.slice((page - 1) * 12, page * 12), total: all.length, page, pageSize: 12 };
  },

  async billingPortal(s, campId, input) {
    await delay();
    who(s, campId);
    const id = `bps_${++billingDb().seq}`;
    billingDb().portal.set(id, { campId, purpose: input.purpose });
    return { url: `/provider/checkout?session=${id}&camp=${campId}&return=${encodeURIComponent(input.returnUrl)}` };
  },

  async completePortal(s, campId, sessionId, outcome) {
    await delay();
    const w = who(s, campId);
    const p = billingDb().portal.get(sessionId);
    if (!p || p.campId !== campId) throw notFound();
    billingDb().portal.delete(sessionId);
    if (outcome === "success") {
      const sub = subOf(campId);
      sub.card = { brand: "Visa", last4: "4242", expMonth: 12, expYear: 2030 };
      sub.version += 1;
      if (p.plan) applyPlan(campId, p.plan.plan, p.plan.interval);
      defineBillingAudit(campId, w)(p.plan ? "Checked out" : "Updated payment method");
    }
    return toSubscription(campId);
  },

  async retryPayment(s, campId) {
    await delay();
    const w = who(s, campId);
    const sub = subOf(campId);
    const failed = billingDb().invoices.find((i) => i.campId === campId && i.status === "failed");
    if (!failed) throw conflict("nothing_to_retry", "There's no failed payment to retry.", toSubscription(campId));
    if ((sub.failRetries ?? 0) > 0) {
      sub.failRetries! -= 1;
      throw problem(402, "payment_failed", "Payment declined", "The card was declined again. Update your payment method or try once more.");
    }
    failed.status = "paid";
    overrides().campStatus.delete(campId);
    sub.status = "active";
    sub.renewsOn = dateOf(Date.now() + 30 * DAY);
    sub.version += 1;
    defineBillingAudit(campId, w)("Payment succeeded", { status: "grace" }, { status: "active" });
    bumpAccess(campId);
    return toSubscription(campId);
  },
};
