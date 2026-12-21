// Shared notifications mock (M4 Batch 6). One module for CampConnect, HomeConnect and BusinessConnect. The caller's
// membership of the tenant is resolved first (404 otherwise), and every inbox, mute and preference is keyed by
// suite + tenant + person, so a user never sees another app's or tenant's notifications. Bus alerts are seeded only
// for the people on that ride. Push payloads use the template's lock-screen text: no child names, health or
// location on a locked phone.

import "server-only";
import { conflict, forbidden, validation } from "../../errors";
import { accessIn, defineDomainStore, delay, personFrom } from "../../mock/core";
import type { Session } from "../../contract";
import { NOTIFY_AUTOMATIONS, NOTIFY_CATEGORIES, NOTIFY_DEVICES, NOTIFY_ITEMS, NOTIFY_LOG, NOTIFY_TEMPLATES } from "@/demo-data/notify";
import { who as bizWho } from "../businesses/mock";
import { who as hhWho } from "../households/mock";
import type { NotifyApi } from "./contract";
import type { NotifyAutomation, NotifyDelivery, NotifyDevice, NotifyItem, NotifyPrefs, NotifySide, NotifySuite, NotifyTemplate } from "./types";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

type Personal = { read: Set<string>; muted: Set<string>; prefs: NotifyPrefs };
type StoredDevice = Omit<NotifyDevice, "current">;

function build() {
  const templates = new Map<string, NotifyTemplate & { suite: NotifySuite; tenantId?: string }>();
  for (const suite of Object.keys(NOTIFY_TEMPLATES) as NotifySuite[])
    for (const [id, key, category, channels, title, body, lockScreen, audience] of NOTIFY_TEMPLATES[suite]) {
      const cat = NOTIFY_CATEGORIES[suite].find((c) => c.key === category)!;
      templates.set(id, { id, key, category, categoryLabel: cat.label, channels, title, body, lockScreen, sensitive: Boolean(cat.sensitive), audience, enabled: true, updatedOn: hoursAgo(24 * 20), version: 1, suite });
    }
  return { automations: new Map<string, NotifyAutomation>(), personal: new Map<string, Personal>(), devices: new Map<string, StoredDevice[]>(), templates, templateEdits: new Map<string, NotifyTemplate>() };
}
const db = defineDomainStore("notify", build);

type Viewer = { suite: NotifySuite; tenantId: string; tenantName: string; personId: string; admin: boolean; timeZone: string };

function viewer(session: Session, side: NotifySide): Viewer {
  if (side.suite === "campconnect") {
    const { person, camp, access } = accessIn(session, side.tenantId);
    return { suite: side.suite, tenantId: camp.id, tenantName: camp.name, personId: person.id, admin: access.roles.some((r) => r.role === "camp_admin"), timeZone: camp.timeZone };
  }
  if (side.suite === "homeconnect") {
    const w = hhWho(session, side.tenantId);
    return { suite: side.suite, tenantId: w.h.id, tenantName: w.h.name, personId: w.person.id, admin: w.perms.includes("staff.manage"), timeZone: w.h.timeZone };
  }
  const w = bizWho(session, side.tenantId);
  return { suite: side.suite, tenantId: w.b.id, tenantName: w.b.name, personId: w.person.id, admin: w.perms.includes("workspace.manage"), timeZone: w.b.timeZone };
}

function personal(v: Viewer): Personal {
  const key = `${v.suite}~${v.tenantId}~${v.personId}`;
  let p = db().personal.get(key);
  if (!p) {
    p = {
      read: new Set(NOTIFY_ITEMS[v.suite].filter(([, , , , h]) => h > 24).map(([id]) => id)),
      muted: new Set(),
      prefs: {
        categories: NOTIFY_CATEGORIES[v.suite].map((c) => ({ key: c.key, label: c.label, description: c.description, locked: Boolean(c.locked), inApp: c.defaults[0], push: c.defaults[1], email: c.defaults[2] })),
        quietHours: { enabled: true, start: "22:00", end: "07:00" },
        delivery: { mode: "instant", dailyAt: "18:00" },
        scheduled: [],
        timeZone: v.timeZone,
        version: 1,
      },
    };
    db().personal.set(key, p);
  }
  return p;
}

function scheduledFor(v: Viewer, p: Personal): NotifyPrefs["scheduled"] {
  const out: NotifyPrefs["scheduled"] = [];
  const next = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date();
    d.setHours(h!, m!, 0, 0);
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
    return d.toISOString();
  };
  const first = NOTIFY_ITEMS[v.suite].find(([, , , , , urgent]) => !urgent);
  if (p.prefs.quietHours.enabled && first) out.push({ id: `sch_q_${first[0]}`, title: first[2], channel: "push", deliverAt: next(p.prefs.quietHours.end), reason: "quiet_hours" });
  if (p.prefs.delivery.mode !== "instant") {
    const at = p.prefs.delivery.mode === "daily" ? next(p.prefs.delivery.dailyAt) : new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000).toISOString();
    out.push({ id: "sch_digest", title: `${p.prefs.delivery.mode === "daily" ? "Daily" : "Hourly"} digest: ${NOTIFY_ITEMS[v.suite].length} updates`, channel: "email", deliverAt: at, reason: "digest" });
  }
  return out;
}

function items(v: Viewer, p: Personal): NotifyItem[] {
  const cats = NOTIFY_CATEGORIES[v.suite];
  return NOTIFY_ITEMS[v.suite]
    .filter(([, , , , , , , onlyFor]) => !onlyFor || onlyFor.includes(v.personId))
    .map(([id, category, title, body, h, urgent, link]) => ({
      id,
      category,
      categoryLabel: cats.find((c) => c.key === category)?.label ?? category,
      title,
      body,
      at: hoursAgo(h),
      read: p.read.has(id),
      urgent,
      link,
      muted: p.muted.has(category),
    }));
}

function devicesOf(personId: string): StoredDevice[] {
  let list = db().devices.get(personId);
  if (!list) {
    list = NOTIFY_DEVICES.map(([id, name, platform, browser, added, seen]) => ({ id: `${id}_${personId}`, name, platform, browser, addedOn: hoursAgo(added * 24), lastSeen: hoursAgo(seen), status: "active" as const }));
    db().devices.set(personId, list);
  }
  return list;
}

function templatesOf(v: Viewer): NotifyTemplate[] {
  return [...db().templates.values()]
    .filter((t) => t.suite === v.suite)
    .map((stored) => {
      const t: NotifyTemplate = { id: stored.id, key: stored.key, category: stored.category, categoryLabel: stored.categoryLabel, channels: stored.channels, title: stored.title, body: stored.body, lockScreen: stored.lockScreen, sensitive: stored.sensitive, audience: stored.audience, enabled: stored.enabled, updatedOn: stored.updatedOn, version: stored.version };
      return db().templateEdits.get(`${v.tenantId}~${t.id}`) ?? t;
    });
}

function logOf(v: Viewer): NotifyDelivery[] {
  return NOTIFY_LOG[v.suite].map(([template, recipient, channel, status, payload, detail, h], i) => ({
    id: `dl_${v.suite}_${i}`,
    at: hoursAgo(h),
    template,
    recipient,
    channel,
    status,
    payload: payload.replace("{camp}", v.tenantName),
    detail,
  }));
}

function automationsOf(v: Viewer): NotifyAutomation[] {
  if (v.suite !== "businessconnect") throw forbidden("Automations are part of BusinessConnect.");
  return NOTIFY_AUTOMATIONS.map(([id, name, trigger, action, channels, offsetHours, enabled, runs7d, last]) => {
    const key = `${v.tenantId}~${id}`;
    let a = db().automations.get(key);
    if (!a) {
      a = { id, name, trigger, action, channels, offsetHours, enabled, runs7d, lastRunAt: last === null ? null : hoursAgo(last), version: 1 };
      db().automations.set(key, a);
    }
    return a;
  });
}

export const notifyMock: NotifyApi = {
  async notifyAutomations(session, side) {
    await delay();
    const v = viewer(session, side);
    return { items: automationsOf(v).map((a) => ({ ...a })), canEdit: v.admin };
  },

  async updateNotifyAutomation(session, side, automationId, input, version) {
    await delay();
    const v = viewer(session, side);
    if (!v.admin) throw forbidden("Only owners and admins can change automations.");
    const a = automationsOf(v).find((x) => x.id === automationId);
    if (!a) throw validation([{ field: "automationId", code: "unknown", message: "This automation doesn't exist." }]);
    if (a.version !== version) throw conflict("stale", "Someone else changed this automation. Reload to see the latest.");
    if (Math.abs(input.offsetHours) > 24 * 30) throw validation([{ field: "offsetHours", code: "range", message: "Choose up to 30 days before or after." }]);
    Object.assign(a, { enabled: input.enabled, offsetHours: input.offsetHours, version: a.version + 1 });
    return { ...a };
  },


  async notifyInbox(session, side, filter) {
    await delay();
    const v = viewer(session, side);
    const p = personal(v);
    const all = items(v, p);
    const list = filter === "unread" ? all.filter((i) => !i.read) : filter === "urgent" ? all.filter((i) => i.urgent) : all;
    return {
      tenantName: v.tenantName,
      items: list,
      unreadCount: all.filter((i) => !i.read && !i.muted).length,
      mutedCategories: [...p.muted],
      categories: NOTIFY_CATEGORIES[v.suite].map((c) => ({ key: c.key, label: c.label })),
    };
  },

  async notifyMarkRead(session, side, ids) {
    await delay();
    const v = viewer(session, side);
    const p = personal(v);
    const all = items(v, p);
    for (const i of all) if (ids === "all" || ids.includes(i.id)) p.read.add(i.id);
    return { unreadCount: all.filter((i) => !p.read.has(i.id) && !i.muted).length };
  },

  async notifyMuteCategory(session, side, category, muted) {
    await delay();
    const v = viewer(session, side);
    const cat = NOTIFY_CATEGORIES[v.suite].find((c) => c.key === category);
    if (!cat) throw validation([{ field: "category", code: "unknown", message: "Choose a category." }]);
    if (cat.locked && muted) throw conflict("locked_category", `${cat.label} can't be muted.`);
    const p = personal(v);
    if (muted) p.muted.add(category);
    else p.muted.delete(category);
    return { mutedCategories: [...p.muted] };
  },

  async notifyPrefs(session, side) {
    await delay();
    const v = viewer(session, side);
    const p = personal(v);
    return { ...p.prefs, scheduled: scheduledFor(v, p) };
  },

  async updateNotifyPrefs(session, side, input, version) {
    await delay();
    const v = viewer(session, side);
    const p = personal(v);
    if (version !== p.prefs.version) throw conflict("stale", "These settings changed in another window. Reload to see the latest.");
    if (input.quietHours.enabled && input.quietHours.start === input.quietHours.end)
      throw validation([{ field: "quietHours", code: "same_time", message: "Quiet hours need different start and end times." }]);
    p.prefs = {
      ...p.prefs,
      categories: p.prefs.categories.map((c) => {
        const next = input.categories.find((x) => x.key === c.key);
        if (!next) return c;
        // Locked categories (safety) stay on in-app and push.
        return c.locked ? { ...c, email: next.email } : { ...c, inApp: next.inApp, push: next.push, email: next.email };
      }),
      quietHours: input.quietHours,
      delivery: input.delivery,
      version: p.prefs.version + 1,
    };
    return { ...p.prefs, scheduled: scheduledFor(v, p) };
  },

  async notifyDevices(session) {
    await delay();
    const person = personFrom(session);
    return devicesOf(person.id).map((d, i) => ({ ...d, current: i === 0 && d.status === "active" }));
  },

  async revokeNotifyDevice(session, deviceId) {
    await delay();
    const person = personFrom(session);
    const list = devicesOf(person.id);
    const d = list.find((x) => x.id === deviceId);
    if (!d) throw validation([{ field: "deviceId", code: "unknown", message: "This device isn't registered." }]);
    d.status = "revoked";
    return list.map((x, i) => ({ ...x, current: i === 0 && x.status === "active" }));
  },

  async notifyAdmin(session, side) {
    await delay();
    const v = viewer(session, side);
    if (!v.admin) throw forbidden("Only admins see notification templates and the delivery log.");
    return { tenantName: v.tenantName, templates: templatesOf(v), log: logOf(v), canEdit: true };
  },

  async updateNotifyTemplate(session, side, templateId, input, version) {
    await delay();
    const v = viewer(session, side);
    if (!v.admin) throw forbidden("Only admins can change notification templates.");
    const t = templatesOf(v).find((x) => x.id === templateId);
    if (!t) throw validation([{ field: "templateId", code: "unknown", message: "This template doesn't exist." }]);
    if (t.version !== version) throw conflict("stale", "Someone else changed this template. Reload to see the latest.");
    const next: NotifyTemplate = { ...t, title: input.title, body: input.body, enabled: input.enabled, updatedOn: new Date().toISOString(), version: t.version + 1 };
    db().templateEdits.set(`${v.tenantId}~${t.id}`, next);
    return next;
  },
};
