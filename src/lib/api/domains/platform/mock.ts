// Platform console mock (PLT-01…06). The five demo camps are live tenants: suspending one or overriding an
// entitlement changes what its members see. The other 19 tenants are synthetic (demo-data/platform.ts).

import "server-only";
import type { Session } from "../../contract";
import { conflict, notFound, validation } from "../../errors";
import { defineDomainStore, delay, personFrom } from "../../mock/core";
import { campStatusOf, effectiveFeatures, overrides } from "../../mock/overrides";
import { emit, store } from "../../mock/store";
import { BILLING_CURRENCY, planCatalog } from "@/demo-data/billing";
import { platformAuditSeed, supportTickets, syntheticTenants } from "@/demo-data/platform";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { featurePlan, featuresForPlan, type FeatureKey, type PlanKey } from "@/lib/entitlements/plans";
import { billingDb } from "../billing/mock";
import type { PlatformApi } from "./contract";
import type { PlatformAuditEntry, PlatformInvoice, SupportTicket, Tenant, TenantDetail, TenantStatus } from "./types";

const DAY = 86_400_000;
const money = (amountMinor: number) => ({ amountMinor, currency: BILLING_CURRENCY });
const PLANS: PlanKey[] = ["starter", "plus", "premium", "enterprise"];

function build() {
  const now = Date.now();
  const synthetic = syntheticTenants.map((t) => ({
    ...t,
    createdAt: new Date(now + t.createdDay * DAY).toISOString(),
    graceEndsAt: t.status === "grace" ? new Date(now + 4 * DAY).toISOString() : undefined,
    overrides: new Map<FeatureKey, { enabled: boolean; reason: string; expiresAt?: string }>(),
    version: 1,
  }));
  // Synthetic invoices: two each for the first 18 tenants plus one for the 19th (37) — with the demo camps' 23, 60 in all.
  const invoices: PlatformInvoice[] = [];
  synthetic.forEach((t, i) => {
    const n = i < 18 ? 2 : 1;
    const cat = planCatalog.find((p) => p.key === t.plan)!;
    for (let k = 0; k < n; k++)
      invoices.push({
        id: `pinv_${t.id}_${k}`,
        number: `CM-${t.slug.slice(0, 3).toUpperCase()}-${2000 + i * 2 + k}`,
        tenantId: t.id,
        tenantName: t.name,
        issuedOn: new Date(now - (k * 30 + (i % 20)) * DAY).toISOString().slice(0, 10),
        amount: money(t.interval === "monthly" ? cat.monthlyMinor : cat.annualMinor),
        status: k === 0 && (t.status === "past_due" || t.status === "grace") ? "failed" : k === 0 && t.status === "suspended" ? "open" : "paid",
      });
  });
  return {
    synthetic,
    invoices,
    tickets: supportTickets.map((t) => ({
      ...t,
      openedAt: new Date(now - t.openedHoursAgo * 3_600_000).toISOString(),
      messages: t.messages.map((m) => ({ by: m.by, at: new Date(now - m.hoursAgo * 3_600_000).toISOString(), body: m.body, internal: !!m.internal })),
    })),
    audit: platformAuditSeed.map<PlatformAuditEntry>((a, i) => ({ id: `pa_${i}`, at: new Date(now - a.minutesAgo * 60_000).toISOString(), actor: a.actor, action: a.action, tenantId: a.tenantId, reason: a.reason })),
    versions: new Map<string, number>(),
    seq: 100,
  };
}

const db = defineDomainStore("platform", build);

function staff(s: Session) {
  const person = personFrom(s);
  if (!person.memberships.some((m) => m.roles.includes("platform_admin"))) throw notFound();
  return person;
}

const mrrOf = (plan: PlanKey, interval: "monthly" | "annual", status: TenantStatus, percentOff = 0) => {
  if (status === "trialing" || status === "cancelled") return 0;
  const c = planCatalog.find((p) => p.key === plan)!;
  return Math.round((interval === "monthly" ? c.monthlyMinor : c.annualMinor / 12) * (1 - percentOff / 100));
};

function demoTenants(): Tenant[] {
  return store().camps.map((camp) => {
    const sub = billingDb().subs.get(camp.id);
    const st = campStatusOf(camp.id);
    const status: TenantStatus = st.status === "grace" ? "grace" : st.status === "suspended" ? "suspended" : (sub?.status ?? "active");
    return {
      id: camp.id,
      name: camp.name,
      slug: camp.slug,
      plan: camp.plan,
      status,
      interval: sub?.interval ?? "monthly",
      residents: sub?.usage.residents ?? 0,
      mrr: money(mrrOf(camp.plan, sub?.interval ?? "monthly", status, sub?.coupon?.percentOff)),
      country: "AE",
      createdAt: new Date(store().createdAt - 400 * DAY).toISOString(),
      ownerName: store().people.find((p) => p.memberships.some((m) => m.campId === camp.id && m.roles.includes("camp_admin")))?.name ?? "—",
      graceEndsAt: st.graceEndsAt,
      demo: true,
    };
  });
}

function allTenants(): Tenant[] {
  const synthetic = db().synthetic.map<Tenant>((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    plan: t.plan,
    status: t.status,
    interval: t.interval,
    residents: t.residents,
    mrr: money(mrrOf(t.plan, t.interval, t.status)),
    country: t.country,
    createdAt: t.createdAt,
    ownerName: t.ownerName,
    graceEndsAt: t.graceEndsAt,
    demo: false,
  }));
  return [...demoTenants(), ...synthetic];
}

function allInvoices(): PlatformInvoice[] {
  const names = new Map(store().camps.map((c) => [c.id, c.name]));
  const demo = billingDb().invoices.map<PlatformInvoice>((i) => ({ id: i.id, number: i.number, tenantId: i.campId, tenantName: names.get(i.campId) ?? i.campId, issuedOn: i.issuedOn, amount: i.amount, status: i.status }));
  return [...demo, ...db().invoices].sort((a, b) => b.issuedOn.localeCompare(a.issuedOn));
}

const tenantName = (id: string) => allTenants().find((t) => t.id === id)?.name ?? id;
const toTicket = (t: ReturnType<typeof db>["tickets"][number]): SupportTicket => ({
  id: t.id,
  tenantId: t.tenantId,
  tenantName: tenantName(t.tenantId),
  subject: t.subject,
  category: t.category,
  priority: t.priority,
  status: t.status,
  openedAt: t.openedAt,
  requester: t.requester,
  assignee: t.assignee,
  messages: t.messages,
});

function paged<T>(items: T[], page = 1, pageSize = 20) {
  const p = Math.max(1, page);
  return { items: items.slice((p - 1) * pageSize, p * pageSize), total: items.length, page: p, pageSize };
}

function audit(actor: string, action: string, tenantId?: string, reason?: string) {
  db().audit.unshift({ id: `pa_${++db().seq}`, at: new Date().toISOString(), actor, action, tenantId, reason });
}

function detail(id: string): TenantDetail {
  const t = allTenants().find((x) => x.id === id);
  if (!t) throw notFound();
  const ov = t.demo ? (overrides().entitlements.get(id) ?? new Map<FeatureKey, { enabled: boolean; reason: string; expiresAt?: string }>()) : db().synthetic.find((x) => x.id === id)!.overrides;
  const planSet = new Set(featuresForPlan(t.plan));
  const effective = new Set(t.demo ? effectiveFeatures(id, featuresForPlan(t.plan)) : featuresForPlan(t.plan));
  if (!t.demo) for (const [f, o] of ov) {
    if (o.enabled) effective.add(f);
    else effective.delete(f);
  }
  return {
    ...t,
    features: (Object.keys(featurePlan) as FeatureKey[]).map((key) => ({ key, label: featureLabels[key], inPlan: planSet.has(key), effective: effective.has(key) })),
    overrides: [...ov].map(([feature, o]) => ({ feature, label: featureLabels[feature], enabled: o.enabled, reason: o.reason, expiresAt: o.expiresAt })),
    invoices: allInvoices().filter((i) => i.tenantId === id).slice(0, 6),
    tickets: db().tickets.filter((x) => x.tenantId === id).map(toTicket),
    history: db()
      .audit.filter((a) => a.tenantId === id)
      .map((a) => ({ ...a, tenantName: t.name })),
    version: db().versions.get(id) ?? 1,
  };
}

function notifyCamp(campId: string) {
  for (const p of store().people.filter((x) => x.memberships.some((m) => m.campId === campId)))
    emit(campId, { topic: `user:${p.id}`, type: "access.changed", occurredAt: new Date().toISOString(), data: { reason: "tenant_changed" } });
}

export const platformMock: PlatformApi = {
  async platformOverview(s) {
    await delay();
    staff(s);
    const tenants = allTenants();
    const byStatus = { trialing: 0, active: 0, past_due: 0, grace: 0, suspended: 0, cancelled: 0 } as Record<TenantStatus, number>;
    const byPlan = { starter: 0, plus: 0, premium: 0, enterprise: 0 } as Record<PlanKey, number>;
    for (const t of tenants) {
      byStatus[t.status] += 1;
      byPlan[t.plan] += 1;
    }
    const mrr = tenants.reduce((sum, t) => sum + t.mrr.amountMinor, 0);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setUTCMonth(d.getUTCMonth() - (5 - i));
      return { month: d.toISOString().slice(0, 7), mrrMinor: Math.round(mrr * (0.78 + i * 0.044)) };
    });
    return {
      tenants: tenants.length,
      byStatus,
      byPlan,
      mrr: money(mrr),
      failedPayments: allInvoices().filter((i) => i.status === "failed").length,
      trialsEndingSoon: byStatus.trialing,
      openTickets: db().tickets.filter((t) => t.status !== "resolved").length,
      mrrTrend: months,
      attention: tenants
        .filter((t) => t.status === "grace" || t.status === "past_due" || t.status === "suspended")
        .map((t) => ({ tenantId: t.id, name: t.name, reason: t.status === "grace" ? "In grace period" : t.status === "past_due" ? "Payment failed" : "Suspended" })),
    };
  },

  async platformTenants(s, q) {
    await delay();
    staff(s);
    const needle = q.q?.trim().toLowerCase();
    const items = allTenants()
      .filter((t) => (!q.status || t.status === q.status) && (!q.plan || t.plan === q.plan))
      .filter((t) => !needle || `${t.name} ${t.slug} ${t.ownerName}`.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name));
    return paged(items, q.page);
  },

  async platformTenant(s, id) {
    await delay();
    staff(s);
    return detail(id);
  },

  async setTenantStatus(s, id, input, version) {
    await delay();
    const me = staff(s);
    const cur = detail(id);
    if (cur.version !== version) throw conflict("version_mismatch", "This tenant changed meanwhile. Review the latest details.", cur);
    if (!input.reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
    const days = Math.min(30, Math.max(1, input.days ?? 7));
    const label = { suspend: "Suspended", restore: "Restored", extend_grace: `Extended grace period by ${days} days` }[input.action];
    if (input.action === "suspend" && cur.status === "suspended") throw conflict("already_suspended", "This tenant is already suspended.", cur);
    if (input.action === "extend_grace" && cur.status !== "grace" && cur.status !== "past_due") throw conflict("not_in_grace", "Only a tenant with a failed payment has a grace period.", cur);
    if (cur.demo) {
      const o = overrides().campStatus;
      if (input.action === "suspend") o.set(id, { status: "suspended" });
      else if (input.action === "restore") o.delete(id);
      else {
        const base = Math.max(Date.now(), Date.parse(cur.graceEndsAt ?? new Date().toISOString()));
        o.set(id, { status: "grace", graceEndsAt: new Date(base + days * DAY).toISOString() });
      }
      notifyCamp(id);
    } else {
      const t = db().synthetic.find((x) => x.id === id)!;
      if (input.action === "suspend") t.status = "suspended";
      else if (input.action === "restore") t.status = "active";
      else {
        t.status = "grace";
        t.graceEndsAt = new Date(Math.max(Date.now(), Date.parse(t.graceEndsAt ?? new Date().toISOString())) + days * DAY).toISOString();
      }
    }
    db().versions.set(id, cur.version + 1);
    audit(me.name, label, id, input.reason.trim());
    return detail(id);
  },

  async setEntitlementOverride(s, id, feature, input) {
    await delay();
    const me = staff(s);
    const cur = detail(id);
    const map = cur.demo
      ? (() => {
          const all = overrides().entitlements;
          if (!all.has(id)) all.set(id, new Map());
          return all.get(id)!;
        })()
      : db().synthetic.find((x) => x.id === id)!.overrides;
    if (!input) {
      map.delete(feature);
      audit(me.name, `Removed entitlement override: ${featureLabels[feature]}`, id);
    } else {
      if (!input.reason.trim()) throw validation([{ field: "reason", code: "required", message: "Give a reason." }]);
      if (input.expiresOn && input.expiresOn < new Date().toISOString().slice(0, 10)) throw validation([{ field: "expiresOn", code: "past", message: "Choose a future date." }]);
      map.set(feature, { enabled: input.enabled, reason: input.reason.trim(), expiresAt: input.expiresOn ? new Date(`${input.expiresOn}T23:59:59Z`).toISOString() : undefined });
      audit(me.name, `${input.enabled ? "Added" : "Removed"} entitlement override: ${featureLabels[feature]}`, id, input.reason.trim());
    }
    db().versions.set(id, cur.version + 1);
    if (cur.demo) notifyCamp(id);
    return detail(id);
  },

  async platformPlans(s) {
    await delay();
    staff(s);
    const tenants = allTenants();
    return PLANS.map((key) => {
      const c = planCatalog.find((p) => p.key === key)!;
      return { key, monthly: money(c.monthlyMinor), annual: money(c.annualMinor), tenants: tenants.filter((t) => t.plan === key).length, residentsLimit: c.residents, storageGb: c.storageGb, features: featuresForPlan(key) };
    });
  },

  async platformInvoices(s, q) {
    await delay();
    staff(s);
    const needle = q.q?.trim().toLowerCase();
    const items = allInvoices().filter((i) => (!q.status || i.status === q.status) && (!needle || `${i.number} ${i.tenantName}`.toLowerCase().includes(needle)));
    return paged(items, q.page, 25);
  },

  async supportTickets(s, q) {
    await delay();
    staff(s);
    const needle = q.q?.trim().toLowerCase();
    const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
    const items = db()
      .tickets.filter((t) => (!q.status || t.status === q.status) && (!needle || `${t.subject} ${t.requester}`.toLowerCase().includes(needle)))
      .sort((a, b) => rank[a.priority] - rank[b.priority] || b.openedAt.localeCompare(a.openedAt))
      .map(toTicket);
    return paged(items, q.page);
  },

  async supportTicket(s, id) {
    await delay();
    staff(s);
    const t = db().tickets.find((x) => x.id === id);
    if (!t) throw notFound();
    return toTicket(t);
  },

  async updateSupportTicket(s, id, input) {
    await delay();
    const me = staff(s);
    const t = db().tickets.find((x) => x.id === id);
    if (!t) throw notFound();
    if (input.reply !== undefined && !input.reply.trim()) throw validation([{ field: "reply", code: "required", message: "Write a reply." }]);
    if (input.reply) t.messages.push({ by: me.name, at: new Date().toISOString(), body: input.reply.trim(), internal: !!input.internal });
    if (input.assignToMe) t.assignee = me.name;
    if (input.status) {
      t.status = input.status;
      audit(me.name, `Marked ticket ${t.id} ${input.status}`, t.tenantId);
    }
    return toTicket(t);
  },

  async platformAudit(s, q) {
    await delay();
    staff(s);
    return paged(
      db().audit.map((a) => ({ ...a, tenantName: a.tenantId ? tenantName(a.tenantId) : undefined })),
      q.page,
      25,
    );
  },
};
