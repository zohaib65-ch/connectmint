import "server-only";
import { camps } from "@/demo-data/people";
import { feedbackSettingsSeed, ideaCommentSeeds, ideaSeeds, pollSeeds, surveySeeds, voteSeeds, type IdeaSeed, type PollSeed, type SurveySeed } from "@/demo-data/feedback";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import { can } from "@/lib/permissions/access";
import type { Session } from "../../contract";
import { conflict, forbidden, notFound, problem, validation } from "../../errors";
import { accessIn, defineDomainStore, delay } from "../../mock/core";
import { store } from "../../mock/store";
import type { FeedbackApi } from "./contract";
import type { FeedbackManageSettings, FeedbackPoll, Idea, IdeaComment, IdeaStatus, IdeaSummary, ManagedIdea, ManagedPoll, ManagedSurvey, ManagedSurveyStatus, PollInput, Survey, SurveyDraftInput, SurveyQuestion, SurveyResults } from "./types";

const TZ = camps.find((c) => c.id === "camp_alder")!.timeZone;
const at = (d: number, time = "10:00") => zonedToUtc(addDaysToLocalDate(localDateInZone(new Date(), TZ), d), time, TZ);
const personName = (id: string) => store().people.find((p) => p.id === id)?.name ?? "Resident";
const OPEN_STATUSES: string[] = ["open", "under_review"];

type StoredIdea = Omit<IdeaSeed, "d" | "editedD" | "status" | "updates"> & { status: IdeaSeed["status"]; createdAt: string; editedAt?: string; version: number; updates: Idea["updates"] };
type StoredComment = { id: string; ideaId: string; parentId?: string; authorId: string; body: string; createdAt: string; editedAt?: string; deleted: boolean; moderation: IdeaComment["moderation"]; version: number };
type Vote = { personId: string; householdId?: string; value: "up" | "down" };
type StoredPollT = PollSeed & { myVotes: Map<string, string[]>; version: number; audience: string[]; opensAtIso?: string; closesAtIso?: string; closedAt?: string };
type StoredSurveyT = SurveySeed & { version: number; opensAtIso?: string; closesAtIso?: string };
type StoredSettings = (typeof feedbackSettingsSeed)[string] & { duplicateDetection: FeedbackManageSettings["duplicateDetection"]; version: number };

const db = defineDomainStore("feedback", () => ({
  ideas: ideaSeeds.map<StoredIdea>((s) => ({
    ...s,
    createdAt: s.d === 0 ? new Date(Date.now() - 2 * 3_600_000).toISOString() : at(s.d),
    editedAt: s.editedD !== undefined ? at(s.editedD, "11:00") : undefined,
    version: 1,
    updates: (s.updates ?? []).map((u) => ({ status: u.status as IdeaStatus, comment: u.comment, actor: { name: u.actorName, roleLabel: u.roleLabel }, at: at(u.d) })),
  })),
  votes: new Map<string, Vote[]>(ideaSeeds.map((s) => [s.id, voteSeeds.filter((v) => v.ideaId === s.id).map((v) => ({ personId: v.personId, householdId: v.householdId, value: v.value }))])),
  comments: ideaCommentSeeds.map<StoredComment>((c) => ({ id: c.id, ideaId: c.ideaId, parentId: c.parentId, authorId: c.authorId, body: c.body, createdAt: at(c.d), editedAt: c.edited ? at(c.d, "12:00") : undefined, deleted: Boolean(c.deleted), moderation: c.moderation ?? "published", version: 1 })),
  polls: pollSeeds.map<StoredPollT>((p) => ({ ...p, options: p.options.map((o) => ({ ...o })), myVotes: new Map<string, string[]>(), version: 1, audience: ["all"] })),
  responses: new Map<string, Set<string>>(surveySeeds.map((s) => [s.id, new Set(s.respondedBy ?? [])])),
  surveys: surveySeeds.map<StoredSurveyT>((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q })), version: 1 })),
  /** Answers recorded by this session's submissions (never linked to a person). */
  answers: new Map<string, { questionId: string; value: string | string[] }[][]>(),
  settings: Object.fromEntries(Object.entries(feedbackSettingsSeed).map(([k, v]) => [k, { ...v, closeOnStatuses: [...v.closeOnStatuses], categories: [...v.categories], moderation: { ...v.moderation }, duplicateDetection: "fewer", version: 1 }])) as Record<string, StoredSettings>,
  posted: new Map<string, number[]>(),
  idem: new Map<string, unknown>(),
  seq: 1,
}));
const newId = (p: string) => `${p}_${Date.now().toString(36)}${(db().seq += 1).toString(36)}`;
function once<T>(key: string, run: () => T): T {
  const hit = db().idem.get(key);
  if (hit) return hit as T;
  const out = run();
  db().idem.set(key, out);
  return out;
}
/** Spam throttle: at most `max` posts per 10 minutes. */
function throttle(personId: string, kind: string, max: number, noun: string) {
  const k = `${personId}:${kind}`;
  const now = Date.now();
  const list = (db().posted.get(k) ?? []).filter((t) => now - t < 600_000);
  if (list.length >= max) throw problem(429, "rate_limited", "Slow down", `You've posted several ${noun} in a short time. Try again in 10 minutes.`, { current: { retryAfterSeconds: 600 } });
  db().posted.set(k, [...list, now]);
}

function viewer(session: Session, campId: string) {
  const { person, camp } = accessIn(session, campId);
  const m = person.memberships.find((x) => x.campId === campId)!;
  if (!m.roles.includes("resident")) throw forbidden("Feedback is for residents.");
  const settings = db().settings[campId] ?? db().settings.camp_birch!;
  return { person, camp, householdId: m.householdId, committeeIds: (m as { committeeIds?: string[] }).committeeIds ?? [], settings };
}
type Viewer = ReturnType<typeof viewer>;

const voterKey = (v: Viewer) => (v.settings.unit === "household" && v.householdId ? `h:${v.householdId}` : `p:${v.person.id}`);
const keyOf = (vote: Vote, v: Viewer) => (v.settings.unit === "household" && vote.householdId ? `h:${vote.householdId}` : `p:${vote.personId}`);
const myVoteOn = (ideaId: string, v: Viewer) => (db().votes.get(ideaId) ?? []).find((x) => keyOf(x, v) === voterKey(v));
const ideaById = (id: string) => db().ideas.find((i) => i.id === id);
const usedOpenVotes = (v: Viewer) => db().ideas.filter((i) => i.campId === v.camp.id && OPEN_STATUSES.includes(i.status) && myVoteOn(i.id, v)).length;
const remaining = (v: Viewer) => (v.settings.maxOpenVotes === null ? null : Math.max(0, v.settings.maxOpenVotes - usedOpenVotes(v)));
const count = (i: StoredIdea) => i.extraVotes + (db().votes.get(i.id) ?? []).reduce((n, x) => n + (x.value === "up" ? 1 : -1), 0);

function visible(i: StoredIdea, v: Viewer) {
  if (i.campId !== v.camp.id || i.status === "withdrawn") return false;
  return (i.moderation ?? "published") === "published" || i.authorId === v.person.id;
}

function blockedReason(i: StoredIdea, v: Viewer): string | undefined {
  if (i.status === "merged") return "This idea was merged. Vote on the idea it was merged into.";
  if (v.settings.closeOnStatuses.includes(i.status)) return `Voting is closed because this idea is ${statusWord[i.status as IdeaStatus]}.`;
  if ((i.moderation ?? "published") !== "published") return "Voting opens once the idea is published.";
  if (!v.settings.allowSelfVote && i.authorId === v.person.id) return "You can't vote on your own idea.";
  const mine = myVoteOn(i.id, v);
  if (mine && mine.personId !== v.person.id) return "Someone in your household already voted.";
  if (mine && !v.settings.allowVoteChange) return "Votes can't be changed on this camp's ideas.";
  if (!mine && remaining(v) === 0) return `You've used all ${v.settings.maxOpenVotes} votes. Remove a vote from another idea first.`;
  return undefined;
}
const statusWord: Record<IdeaStatus, string> = { open: "open", under_review: "under review", planned: "planned", in_progress: "in progress", done: "done", declined: "declined", merged: "merged" };

function summary(i: StoredIdea, v: Viewer): IdeaSummary {
  const comments = db().comments.filter((c) => c.ideaId === i.id && !c.deleted && c.moderation === "published").length;
  return {
    id: i.id,
    title: i.title,
    excerpt: i.description.length > 160 ? `${i.description.slice(0, 157)}…` : i.description,
    status: i.status as IdeaStatus,
    category: i.category,
    author: { id: i.authorId, name: personName(i.authorId) },
    createdAt: i.createdAt,
    editedAt: i.editedAt,
    voteCount: count(i),
    myVote: myVoteOn(i.id, v)?.value ?? null,
    commentCount: comments,
    moderation: i.moderation ?? "published",
    voteBlockedReason: blockedReason(i, v),
  };
}

function detail(i: StoredIdea, v: Viewer): Idea {
  const own = i.authorId === v.person.id;
  const target = i.mergedInto ? ideaById(i.mergedInto) : undefined;
  const reason = blockedReason(i, v);
  return {
    ...summary(i, v),
    description: i.description,
    updates: [...i.updates].sort((a, b) => b.at.localeCompare(a.at)),
    mergedInto: target ? { id: target.id, title: target.title } : undefined,
    hiddenReason: own && i.moderation === "hidden" ? i.hiddenReason : undefined,
    permissions: { canEdit: own && i.status === "open", canWithdraw: own && i.status === "open", canVote: !reason, voteBlockedReason: reason, canComment: i.status !== "merged" && i.status !== "done" && i.status !== "declined" && (i.moderation ?? "published") === "published" },
    version: i.version,
  };
}

function ideaFor(ideaId: string, v: Viewer) {
  const i = ideaById(ideaId);
  if (!i || !visible(i, v)) throw notFound();
  return i;
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
function similarTo(campId: string, text: string, v: Viewer) {
  const w = new Set(words(text));
  if (!w.size || v.settings.duplicateDetection === "off") return [];
  const stem = v.settings.duplicateDetection === "more" ? 4 : 5;
  return db()
    .ideas.filter((i) => i.campId === campId && visible(i, v) && i.status !== "merged" && (i.moderation ?? "published") === "published" && words(i.title).some((x) => w.has(x) || [...w].some((y) => y.startsWith(x.slice(0, stem)))))
    .slice(0, 5)
    .map((i) => ({ id: i.id, title: i.title, status: i.status as IdeaStatus, voteCount: count(i) }));
}

function validateIdea(input: { title: string; description: string; category?: string }, v: Viewer) {
  const errors: { field: string; code: string; message: string }[] = [];
  const t = input.title.trim();
  const d = input.description.trim();
  if (t.length < 8 || t.length > 120) errors.push({ field: "title", code: "length", message: "Give your idea a title of 8 to 120 characters." });
  if (d.length < 20 || d.length > 2000) errors.push({ field: "description", code: "length", message: "Describe your idea in 20 to 2000 characters." });
  if (v.settings.categories.length && !v.settings.categories.includes(input.category ?? "")) errors.push({ field: "category", code: "required", message: "Pick a category." });
  if (errors.length) throw validation(errors);
}

function commentOut(c: StoredComment, v: Viewer): IdeaComment {
  const own = c.authorId === v.person.id;
  return {
    id: c.id,
    parentId: c.parentId,
    author: { id: c.authorId, name: personName(c.authorId) },
    body: c.deleted ? "" : c.body,
    createdAt: c.createdAt,
    editedAt: c.editedAt,
    deleted: c.deleted,
    moderation: c.moderation,
    permissions: { canEdit: own && !c.deleted, canDelete: own && !c.deleted },
    version: c.version,
  };
}

type StoredPoll = StoredPollT;
const pollTimes = (p: StoredPoll) => ({ opensAt: p.opensAtIso ?? at(p.opensD), closesAt: p.closesAtIso ?? at(p.closesD, "18:00") });
function pollStatus(p: StoredPoll): ManagedPoll["status"] {
  const now = new Date().toISOString();
  const t = pollTimes(p);
  if (p.closed || t.closesAt < now) return "closed";
  return t.opensAt > now ? "scheduled" : "open";
}
const pollVisibleTo = (p: StoredPoll, v: Viewer) => pollStatus(p) !== "scheduled" && (p.audience.includes("all") || p.audience.some((a) => v.committeeIds.includes(a.replace("committee:", ""))));
function pollOut(p: StoredPoll, v: Viewer): FeedbackPoll {
  const closesAt = pollTimes(p).closesAt;
  const closed = pollStatus(p) === "closed";
  const mine = p.myVotes.get(v.person.id) ?? [];
  const show = p.resultsVisibility === "always" || closed || (p.resultsVisibility === "after_vote" && mine.length > 0);
  const total = p.options.reduce((n, o) => n + o.votes, 0);
  return {
    id: p.id,
    question: p.question,
    options: p.options.map((o) => ({ id: o.id, label: o.label, count: show ? o.votes : undefined })),
    multiple: p.multiple,
    maxChoices: p.maxChoices,
    anonymous: p.anonymous,
    allowVoteChange: p.allowVoteChange,
    resultsVisibility: p.resultsVisibility,
    opensAt: pollTimes(p).opensAt,
    closesAt: p.closed && p.closedAt ? p.closedAt : closesAt,
    status: closed ? "closed" : "open",
    myVotes: mine,
    totalVotes: show ? total : undefined,
    version: p.version,
  };
}

type StoredSurvey = StoredSurveyT;
const surveyTimes = (s: StoredSurvey) => ({ opensAt: s.opensAtIso ?? at(s.opensD), closesAt: s.closesAtIso ?? at(s.closesD, "18:00") });
function surveyStatus(s: StoredSurvey): ManagedSurveyStatus {
  if (s.status === "draft") return "draft";
  const now = new Date().toISOString();
  const t = surveyTimes(s);
  if (s.status === "closed" || t.closesAt < now) return "closed";
  return t.opensAt > now ? "scheduled" : "open";
}
const inAudience = (s: StoredSurvey, v: Viewer) => {
  const st = surveyStatus(s);
  return s.campId === v.camp.id && (st === "open" || st === "closed") && (s.audience.kind === "all" || v.committeeIds.includes(s.audience.committeeId));
};
function surveyOut(s: StoredSurvey, v: Viewer): Survey {
  const responded = db().responses.get(s.id)!;
  return {
    id: s.id,
    title: s.title,
    intro: s.intro,
    anonymous: s.anonymous,
    opensAt: surveyTimes(s).opensAt,
    closesAt: surveyTimes(s).closesAt,
    status: surveyStatus(s) === "closed" ? "closed" : "open",
    estimatedMinutes: s.estimatedMinutes,
    questions: s.questions,
    questionsLocked: responded.size > 0,
    myStatus: responded.has(v.person.id) ? "submitted" : "not_started",
    version: 1,
  };
}

// ---- FBK-04 management ----

/** Camp-wide audience size the mock reports for "All residents" (the people seed models only some residents). */
const ALL_RESIDENTS = 180;
/** A status change on this idea races another manager the first time (412). */
const RACE_STATUS_ID = "fb_library";
const raced = new Set<string>();
const SETTABLE: IdeaStatus[] = ["open", "under_review", "planned", "in_progress", "done", "declined"];

function manager(session: Session, campId: string) {
  const { person, camp, access } = accessIn(session, campId);
  if (!can(access, "feedback.manage")) throw forbidden("Managing feedback needs the feedback management permission. Ask your camp admin.");
  const roles = person.memberships.find((m) => m.campId === campId)?.roles ?? [];
  return { person, camp, roleLabel: roles.includes("camp_admin") ? "Camp admin" : "Coordinator", settings: db().settings[campId] ?? db().settings.camp_birch! };
}
type Manager = ReturnType<typeof manager>;

function managedIdea(i: StoredIdea): ManagedIdea {
  const last = [...i.updates].sort((a, b) => b.at.localeCompare(a.at))[0]?.at;
  return {
    id: i.id,
    title: i.title,
    excerpt: i.description.length > 160 ? `${i.description.slice(0, 157)}…` : i.description,
    status: i.status as IdeaStatus,
    category: i.category,
    author: { id: i.authorId, name: personName(i.authorId) },
    createdAt: i.createdAt,
    editedAt: i.editedAt,
    updatedAt: [i.createdAt, i.editedAt, last].filter((x): x is string => Boolean(x)).sort().at(-1)!,
    voteCount: count(i),
    commentCount: db().comments.filter((c) => c.ideaId === i.id && !c.deleted && c.moderation === "published").length,
    moderation: i.moderation ?? "published",
    version: i.version,
  };
}

/** The manager's view of one idea, shaped like the resident detail (no vote state). */
function managerDetail(i: StoredIdea): Idea {
  const target = i.mergedInto ? ideaById(i.mergedInto) : undefined;
  return {
    ...managedIdea(i),
    myVote: null,
    description: i.description,
    updates: [...i.updates].sort((a, b) => b.at.localeCompare(a.at)),
    mergedInto: target ? { id: target.id, title: target.title } : undefined,
    permissions: { canEdit: false, canWithdraw: false, canVote: false, canComment: false },
    version: i.version,
  };
}

function managedIdeaFor(ideaId: string, m: Manager) {
  const i = ideaById(ideaId);
  if (!i || i.campId !== m.camp.id || i.status === "withdrawn") throw notFound();
  return i;
}

const audienceKey = (a: SurveySeed["audience"]) => (a.kind === "all" ? "all" : `committee:${a.committeeId}`);
function audienceFrom(key: string, campId: string): SurveySeed["audience"] {
  if (key === "all") return { kind: "all" };
  const c = store().committees.find((x) => `committee:${x.id}` === key && x.campId === campId);
  if (!c) throw validation([{ field: "audience", code: "invalid", message: "Choose who should answer." }]);
  return { kind: "committee", committeeId: c.id, label: c.name };
}
function audienceSize(key: string) {
  if (key === "all") return ALL_RESIDENTS;
  return store().committees.find((x) => `committee:${x.id}` === key)?.memberIds.length ?? 0;
}

function managedPoll(p: StoredPoll): ManagedPoll {
  const t = pollTimes(p);
  return {
    id: p.id,
    question: p.question,
    options: p.options.map((o) => ({ id: o.id, label: o.label, count: o.votes })),
    multiple: p.multiple,
    maxChoices: p.maxChoices,
    anonymous: p.anonymous,
    allowVoteChange: p.allowVoteChange,
    resultsVisibility: p.resultsVisibility,
    opensAt: t.opensAt,
    closesAt: p.closed && p.closedAt ? p.closedAt : t.closesAt,
    status: pollStatus(p),
    totalVotes: p.options.reduce((n, o) => n + o.votes, 0),
    audience: p.audience,
    version: p.version,
  };
}

const responseCount = (s: StoredSurvey) => (s.status === "draft" ? 0 : (db().responses.get(s.id)?.size ?? 0) + (s.extraResponses ?? 0));
function managedSurvey(s: StoredSurvey): ManagedSurvey {
  const t = surveyTimes(s);
  const key = audienceKey(s.audience);
  const n = responseCount(s);
  return { id: s.id, title: s.title, intro: s.intro, anonymous: s.anonymous, audience: key, opensAt: t.opensAt, closesAt: t.closesAt, status: surveyStatus(s), questions: s.questions, questionsLocked: n > 0, responseCount: n, audienceCount: audienceSize(key), version: s.version };
}
function managedSurveyFor(surveyId: string, m: Manager) {
  const s = db().surveys.find((x) => x.id === surveyId && x.campId === m.camp.id);
  if (!s) throw notFound();
  return s;
}

type FieldError = { field: string; code: string; message: string };
const len = (v: string | undefined, min: number, max: number) => (v ?? "").trim().length >= min && (v ?? "").trim().length <= max;
const unique = (xs: string[]) => new Set(xs.map((x) => x.trim().toLowerCase())).size === xs.length;

function surveyErrors(input: SurveyDraftInput, publishing: boolean): FieldError[] {
  const e: FieldError[] = [];
  if (!len(input.title, 5, 120)) e.push({ field: "title", code: "length", message: "Give the survey a title of 5 to 120 characters." });
  if (!publishing) return e;
  if (!len(input.intro, 10, 1000)) e.push({ field: "intro", code: "length", message: "Explain the survey in 10 to 1000 characters." });
  if (input.closesAt <= input.opensAt) e.push({ field: "closesAt", code: "before_open", message: "The survey must close after it opens." });
  if (Date.parse(input.opensAt) < Date.now() - 5 * 60_000) e.push({ field: "opensAt", code: "past", message: "Pick a start time from now." });
  if (!input.questions.length) e.push({ field: "questions", code: "required", message: "Add at least one question." });
  if (input.questions.length > 30) e.push({ field: "questions", code: "too_many", message: "Surveys can have up to 30 questions." });
  input.questions.forEach((q, i) => {
    if (!len(q.prompt, 5, 200)) e.push({ field: `questions.${i}.prompt`, code: "length", message: "Write the question in 5 to 200 characters." });
    if (q.type === "single" || q.type === "multiple") {
      const labels = (q.options ?? []).map((o) => o.label);
      if (labels.length < 2 || labels.length > 10 || labels.some((l) => !len(l, 1, 80)) || !unique(labels)) e.push({ field: `questions.${i}.options`, code: "invalid", message: "Add between 2 and 10 different options." });
      if (q.type === "multiple" && q.maxChoices !== undefined && (q.maxChoices < 2 || q.maxChoices > labels.length)) e.push({ field: `questions.${i}.maxChoices`, code: "invalid", message: "Pick a number up to the number of options." });
    }
    if (q.type === "scale" && !q.scale) e.push({ field: `questions.${i}.scale`, code: "required", message: "Pick a scale." });
    if ((q.scaleLabels ?? []).some((l) => l.length > 30)) e.push({ field: `questions.${i}.scaleLabels`, code: "length", message: "Keep each label under 30 characters." });
  });
  return e;
}

/** Deterministic 0..1 from a string, for mock results. */
function rand(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}
const SAMPLE_TEXT = ["More shade by the playground, please.", "The new bus timetable works well for us.", "Faster replies on maintenance requests.", "Keep the pool open later in summer.", "More events for teenagers.", "Thank you to the volunteers."];

function results(s: StoredSurvey): SurveyResults {
  const extra = s.extraResponses ?? 0;
  const recorded = db().answers.get(s.id) ?? [];
  const n = responseCount(s);
  const audienceCount = audienceSize(audienceKey(s.audience));
  if (s.anonymous && n < 5) return { responseCount: n, audienceCount, suppressed: true, questions: [] };
  const answersFor = (qid: string) => recorded.map((r) => r.find((a) => a.questionId === qid)?.value).filter((v) => v !== undefined);
  const questions = s.questions.map((q: SurveyQuestion) => {
    const mine = answersFor(q.id);
    if (q.type === "text") return { questionId: q.id, prompt: q.prompt, type: q.type, textAnswers: [...mine.map(String).filter((x) => x.trim()), ...SAMPLE_TEXT.slice(0, Math.min(extra, SAMPLE_TEXT.length))] };
    if (q.type === "scale") {
      const [lo, hi] = q.scale === "0-10" ? [0, 10] : [1, 5];
      const dist = Array.from({ length: hi - lo + 1 }, (_, k) => ({ label: String(lo + k), count: Math.round(extra * (0.4 + rand(`${s.id}${q.id}${k}`)) * (k + 1) / ((hi - lo + 1) * (hi - lo + 2) / 2) * 0.9) }));
      for (const v of mine) {
        const row = dist.find((d) => d.label === String(v));
        if (row) row.count += 1;
      }
      const total = dist.reduce((t, d) => t + d.count, 0);
      return { questionId: q.id, prompt: q.prompt, type: q.type, distribution: dist, average: total ? Math.round((dist.reduce((t, d) => t + Number(d.label) * d.count, 0) / total) * 10) / 10 : undefined };
    }
    const opts = q.options ?? [];
    const w = opts.map((o) => 0.3 + rand(`${s.id}${q.id}${o.id}`));
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    const dist = opts.map((o, k) => ({ label: o.label, count: Math.round((extra * w[k]!) / sum) + mine.filter((v) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).length }));
    return { questionId: q.id, prompt: q.prompt, type: q.type, distribution: dist };
  });
  return { responseCount: n, audienceCount, suppressed: false, questions };
}

function pollErrors(input: PollInput): FieldError[] {
  const e: FieldError[] = [];
  if (!len(input.question, 5, 200)) e.push({ field: "question", code: "length", message: "Write a question of 5 to 200 characters." });
  if (input.options.length < 2 || input.options.length > 10) e.push({ field: "options", code: "count", message: "Add between 2 and 10 options." });
  else if (input.options.some((o) => !len(o, 1, 80))) e.push({ field: "options", code: "length", message: "Each option needs text, up to 80 characters." });
  else if (!unique(input.options)) e.push({ field: "options", code: "unique", message: "Options must be different." });
  if (input.multiple && (!input.maxChoices || input.maxChoices < 2 || input.maxChoices > input.options.length)) e.push({ field: "maxChoices", code: "invalid", message: "Pick how many options people can choose." });
  if (!input.audience.length) e.push({ field: "audience", code: "required", message: "Choose who can vote." });
  const opens = input.opensAt ?? new Date().toISOString();
  if (input.closesAt <= opens || Date.parse(input.closesAt) <= Date.now()) e.push({ field: "closesAt", code: "before_open", message: "The poll must close after it opens." });
  return e;
}

export const feedbackMock: FeedbackApi = {
  async feedbackIdeas(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const text = q.q?.toLowerCase();
    const all = db()
      .ideas.filter((i) => visible(i, v) && (!q.status || i.status === q.status) && (!q.category || i.category === q.category) && (!q.mine || i.authorId === v.person.id) && (!text || `${i.title} ${i.description}`.toLowerCase().includes(text)))
      .sort((a, b) => (q.sort === "top" ? count(b) - count(a) || b.createdAt.localeCompare(a.createdAt) : b.createdAt.localeCompare(a.createdAt)));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map((i) => summary(i, v)), total: all.length, page: q.page };
  },

  async similarIdeas(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    if (q.trim().length < 3) throw problem(422, "query_too_short", "Too short", "Type at least 3 characters.");
    return { items: similarTo(campId, q, v) };
  },

  async createIdea(session, campId, input, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      validateIdea(input, v);
      const candidates = similarTo(campId, input.title, v).filter((c) => !(input.notDuplicateOf ?? []).includes(c.id));
      if (candidates.length) throw conflict("duplicate", "This looks like an idea that's already posted.", { candidates });
      throttle(v.person.id, "idea", 3, "ideas");
      const i: StoredIdea = {
        id: newId("fb"),
        campId,
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category || undefined,
        status: "open",
        authorId: v.person.id,
        moderation: v.settings.moderation.ideas === "review_first" ? "pending_review" : "published",
        extraVotes: 0,
        createdAt: new Date().toISOString(),
        version: 1,
        updates: [],
      };
      db().ideas.push(i);
      db().votes.set(i.id, []);
      return detail(i, v);
    });
  },

  async feedbackIdea(session, campId, ideaId) {
    await delay();
    const v = viewer(session, campId);
    return detail(ideaFor(ideaId, v), v);
  },

  async updateIdea(session, campId, ideaId, input, version) {
    await delay();
    const v = viewer(session, campId);
    const i = ideaFor(ideaId, v);
    if (i.authorId !== v.person.id) throw forbidden("Only the author can edit this idea.");
    if (i.raceStatusOnEdit) {
      i.status = i.raceStatusOnEdit;
      i.updates.push({ status: i.raceStatusOnEdit as IdeaStatus, comment: "Added to the plan for next term.", actor: { name: "Aiko Tanaka", roleLabel: "Camp admin" }, at: new Date().toISOString() });
      i.raceStatusOnEdit = undefined;
      i.version += 1;
    }
    if (i.status !== "open") throw conflict("not_editable", `This idea can no longer be edited because its status changed to ${statusWord[i.status as IdeaStatus]}.`, { status: i.status });
    if (i.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This idea changed since you opened it.");
    validateIdea(input, v);
    Object.assign(i, { title: input.title.trim(), description: input.description.trim(), category: input.category || undefined, editedAt: new Date().toISOString(), version: i.version + 1 });
    return detail(i, v);
  },

  async withdrawIdea(session, campId, ideaId, version) {
    await delay();
    const v = viewer(session, campId);
    const i = ideaFor(ideaId, v);
    if (i.authorId !== v.person.id) throw forbidden("Only the author can withdraw this idea.");
    if (i.status !== "open") throw conflict("not_editable", `This idea can no longer be withdrawn because its status changed to ${statusWord[i.status as IdeaStatus]}.`);
    if (i.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This idea changed since you opened it.");
    i.status = "withdrawn";
    db().votes.set(i.id, []);
  },

  async voteIdea(session, campId, ideaId, value, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const i = ideaFor(ideaId, v);
      if (value === "down" && v.settings.voteType === "up_only") throw validation([{ field: "value", code: "invalid", message: "This camp uses upvotes only." }]);
      const reason = blockedReason(i, v);
      const mine = myVoteOn(i.id, v);
      if (reason && !(mine?.personId === v.person.id && v.settings.allowVoteChange)) {
        const code = reason.startsWith("You can't vote") ? "own_idea_vote_prohibited" : reason.startsWith("Someone") ? "household_already_voted" : reason.startsWith("You've used") ? "vote_limit_reached" : reason.startsWith("Votes can't") ? "vote_change_not_allowed" : "voting_closed";
        throw code === "own_idea_vote_prohibited" ? problem(403, code, "Not allowed", reason) : conflict(code, reason);
      }
      const list = (db().votes.get(i.id) ?? []).filter((x) => keyOf(x, v) !== voterKey(v));
      list.push({ personId: v.person.id, householdId: v.householdId, value });
      db().votes.set(i.id, list);
      return { voteCount: count(i), myVote: value, votesRemaining: remaining(v) };
    });
  },

  async unvoteIdea(session, campId, ideaId) {
    await delay();
    const v = viewer(session, campId);
    const i = ideaFor(ideaId, v);
    const mine = myVoteOn(i.id, v);
    if (v.settings.closeOnStatuses.includes(i.status)) throw conflict("voting_closed", `Voting is closed because this idea is ${statusWord[i.status as IdeaStatus]}.`);
    if (mine && mine.personId !== v.person.id) throw conflict("household_already_voted", "Someone in your household voted on this idea. Only they can remove the vote.");
    if (mine && !v.settings.allowVoteChange) throw conflict("vote_change_not_allowed", "Votes can't be changed on this camp's ideas.");
    db().votes.set(i.id, (db().votes.get(i.id) ?? []).filter((x) => keyOf(x, v) !== voterKey(v)));
    return { voteCount: count(i), myVote: null, votesRemaining: remaining(v) };
  },

  async ideaComments(session, campId, ideaId, q) {
    await delay();
    const v = viewer(session, campId);
    ideaFor(ideaId, v);
    const all = db()
      .comments.filter((c) => c.ideaId === ideaId && (c.moderation === "published" || c.authorId === v.person.id || c.deleted))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map((c) => commentOut(c, v)), total: all.length };
  },

  async createIdeaComment(session, campId, ideaId, input, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const i = ideaFor(ideaId, v);
      if (!detail(i, v).permissions.canComment) throw conflict("comments_closed", "Comments are closed on this idea.");
      const body = input.body.trim();
      if (body.length < 2 || body.length > 1000) throw validation([{ field: "body", code: "length", message: "Write a comment of 2 to 1000 characters." }]);
      if (input.parentId && !db().comments.some((c) => c.id === input.parentId && c.ideaId === ideaId && !c.parentId)) throw validation([{ field: "body", code: "invalid", message: "You can only reply to a top-level comment." }]);
      throttle(v.person.id, "comment", 6, "comments");
      const c: StoredComment = { id: newId("fc"), ideaId, parentId: input.parentId, authorId: v.person.id, body, createdAt: new Date().toISOString(), deleted: false, moderation: v.settings.moderation.comments === "review_first" ? "pending_review" : "published", version: 1 };
      db().comments.push(c);
      return commentOut(c, v);
    });
  },

  async updateIdeaComment(session, campId, commentId, body, version) {
    await delay();
    const v = viewer(session, campId);
    const c = db().comments.find((x) => x.id === commentId);
    if (!c || c.deleted) throw notFound();
    ideaFor(c.ideaId, v);
    if (c.authorId !== v.person.id) throw forbidden("You can only edit your own comments.");
    if (c.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This comment changed since you opened it.");
    const b = body.trim();
    if (b.length < 2 || b.length > 1000) throw validation([{ field: "body", code: "length", message: "Write a comment of 2 to 1000 characters." }]);
    Object.assign(c, { body: b, editedAt: new Date().toISOString(), version: c.version + 1 });
    return commentOut(c, v);
  },

  async deleteIdeaComment(session, campId, commentId) {
    await delay();
    const v = viewer(session, campId);
    const c = db().comments.find((x) => x.id === commentId);
    if (!c || c.deleted) throw notFound();
    if (c.authorId !== v.person.id) throw forbidden("You can only delete your own comments.");
    c.deleted = true;
  },

  async feedbackSettings(session, campId) {
    await delay();
    const v = viewer(session, campId);
    const s = v.settings;
    return { voteType: s.voteType, unit: s.unit, maxOpenVotes: s.maxOpenVotes, votesRemaining: remaining(v), allowVoteChange: s.allowVoteChange, allowSelfVote: s.allowSelfVote, categories: s.categories, moderation: s.moderation.ideas };
  },

  async feedbackPolls(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = db()
      .polls.filter((p) => p.campId === campId && pollVisibleTo(p, v))
      .map((p) => pollOut(p, v))
      .sort((a, b) => (a.status === b.status ? (a.status === "open" ? a.closesAt.localeCompare(b.closesAt) : b.closesAt.localeCompare(a.closesAt)) : a.status === "open" ? -1 : 1));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit), total: all.length };
  },

  async voteFeedbackPoll(session, campId, pollId, optionIds, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const p = db().polls.find((x) => x.id === pollId && x.campId === campId);
      if (!p || !pollVisibleTo(p, v)) throw notFound();
      if (p.closeBeforeVote && !p.closed) {
        p.closed = true;
        p.closedAt = new Date(Date.now() - 30_000).toISOString();
      }
      const out = pollOut(p, v);
      if (out.status === "closed") {
        const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(out.closesAt));
        throw conflict("poll_closed", `This poll closed at ${time}. Your vote wasn't counted.`);
      }
      const mine = p.myVotes.get(v.person.id) ?? [];
      if (mine.length && !p.allowVoteChange) throw conflict("vote_change_not_allowed", "This poll doesn't allow changing your vote.");
      const ids = [...new Set(optionIds)].filter((id) => p.options.some((o) => o.id === id));
      if (!ids.length || (!p.multiple && ids.length > 1) || (p.maxChoices && ids.length > p.maxChoices)) throw problem(422, "too_many_options", "Check your choices", p.maxChoices ? `Choose up to ${p.maxChoices} options.` : "Choose one option.");
      for (const o of p.options) {
        if (mine.includes(o.id)) o.votes -= 1;
        if (ids.includes(o.id)) o.votes += 1;
      }
      p.myVotes.set(v.person.id, ids);
      p.version += 1;
      return pollOut(p, v);
    });
  },

  async feedbackSurveys(session, campId, q) {
    await delay();
    const v = viewer(session, campId);
    const all = db()
      .surveys.filter((s) => inAudience(s, v))
      .map((s) => surveyOut(s, v))
      .sort((a, b) => (a.status === b.status ? a.closesAt.localeCompare(b.closesAt) : a.status === "open" ? -1 : 1));
    return {
      items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map((s) => ({ id: s.id, title: s.title, closesAt: s.closesAt, anonymous: s.anonymous, estimatedMinutes: s.estimatedMinutes, questionCount: s.questions.length, status: s.status, myStatus: s.myStatus })),
      total: all.length,
    };
  },

  async feedbackSurvey(session, campId, surveyId) {
    await delay();
    const v = viewer(session, campId);
    const s = db().surveys.find((x) => x.id === surveyId);
    if (!s || !inAudience(s, v)) throw notFound();
    return surveyOut(s, v);
  },

  async submitSurvey(session, campId, surveyId, answers, key) {
    await delay();
    const v = viewer(session, campId);
    return once(`${v.person.id}:${key}`, () => {
      const s = db().surveys.find((x) => x.id === surveyId);
      if (!s || !inAudience(s, v)) throw notFound();
      if (s.closeOnSubmit) {
        s.closeOnSubmit = false;
        s.status = "closed";
      }
      const responded = db().responses.get(s.id)!;
      if (responded.has(v.person.id)) throw conflict("already_responded", "You've already answered this survey.");
      if (surveyStatus(s) === "closed") {
        const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date());
        throw conflict("survey_closed", `This survey closed at ${time}, so your answers weren't sent.`);
      }
      const errors: { field: string; code: string; message: string }[] = [];
      for (const q of s.questions) {
        const a = answers.find((x) => x.questionId === q.id)?.value;
        const empty = a === undefined || (Array.isArray(a) ? a.length === 0 : !String(a).trim());
        if (q.required && empty) errors.push({ field: q.id, code: "required", message: "Choose an answer to continue." });
        if (Array.isArray(a) && q.maxChoices && a.length > q.maxChoices) errors.push({ field: q.id, code: "too_many", message: `Choose up to ${q.maxChoices} answers.` });
        if (typeof a === "string" && a.length > 1000) errors.push({ field: q.id, code: "too_long", message: "Write an answer, up to 1000 characters." });
      }
      if (errors.length) throw validation(errors);
      // Anonymous surveys keep only the fact that the person responded; answers are never linked to them.
      responded.add(v.person.id);
      db().answers.set(s.id, [...(db().answers.get(s.id) ?? []), answers]);
      return { submittedAt: new Date().toISOString() };
    });
  },

  async manageIdeas(session, campId, q) {
    await delay();
    const m = manager(session, campId);
    const day = (iso: string) => localDateInZone(new Date(iso), m.camp.timeZone);
    const all = db()
      .ideas.filter((i) => i.campId === campId && i.status !== "withdrawn" && (!q.status || i.status === q.status) && (!q.category || i.category === q.category) && (!q.from || day(i.createdAt) >= q.from) && (!q.to || day(i.createdAt) <= q.to))
      .sort((a, b) => (q.sort === "votes" ? count(b) - count(a) || b.createdAt.localeCompare(a.createdAt) : b.createdAt.localeCompare(a.createdAt)));
    return { items: all.slice((q.page - 1) * q.limit, q.page * q.limit).map(managedIdea), total: all.length };
  },

  async changeIdeaStatus(session, campId, ideaId, input, version) {
    await delay();
    const m = manager(session, campId);
    const i = managedIdeaFor(ideaId, m);
    if (i.status === "merged") throw conflict("already_merged", "This idea was merged into another idea, so its status can't change.");
    if (i.id === RACE_STATUS_ID && !raced.has(i.id)) {
      raced.add(i.id);
      i.status = "under_review";
      i.updates.push({ status: "under_review", comment: "We're looking at costs with the facilities team.", actor: { name: "Samir Tanaka", roleLabel: "Coordinator" }, at: new Date().toISOString() });
      i.version += 1;
    }
    if (i.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Another manager updated this idea. We loaded the latest version.");
    const e: FieldError[] = [];
    if (!SETTABLE.includes(input.status as IdeaStatus) || input.status === i.status) e.push({ field: "status", code: "invalid", message: "Pick a new status." });
    if (!len(input.comment, 10, 1000)) e.push({ field: "comment", code: "length", message: "Explain the update to residents in 10 to 1000 characters." });
    if (e.length) throw validation(e);
    i.status = input.status;
    i.updates.push({ status: input.status as IdeaStatus, comment: input.comment.trim(), actor: { name: m.person.name, roleLabel: m.roleLabel }, at: new Date().toISOString() });
    i.version += 1;
    return managerDetail(i);
  },

  async mergeIdea(session, campId, ideaId, input, version) {
    await delay();
    const m = manager(session, campId);
    const i = managedIdeaFor(ideaId, m);
    if (i.status === "merged") throw conflict("already_merged", "This idea was already merged.");
    if (i.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Another manager updated this idea. We loaded the latest version.");
    const t = ideaById(input.targetIdeaId);
    if (!t || t.campId !== campId || t.id === i.id || !OPEN_STATUSES.includes(t.status)) throw conflict("invalid_target", "Pick an open idea other than this one to merge into.");
    if (!len(input.comment, 10, 1000)) throw validation([{ field: "comment", code: "length", message: "Explain the update to residents in 10 to 1000 characters." }]);
    const targetVotes = db().votes.get(t.id) ?? [];
    for (const vote of db().votes.get(i.id) ?? []) if (!targetVotes.some((x) => x.personId === vote.personId || (vote.householdId && x.householdId === vote.householdId))) targetVotes.push(vote);
    db().votes.set(t.id, targetVotes);
    db().votes.set(i.id, []);
    t.extraVotes += i.extraVotes;
    i.extraVotes = 0;
    const now = new Date().toISOString();
    i.status = "merged";
    i.mergedInto = t.id;
    i.updates.push({ status: "merged", comment: input.comment.trim(), actor: { name: m.person.name, roleLabel: m.roleLabel }, at: now });
    i.version += 1;
    t.version += 1;
    return { target: managerDetail(t) };
  },

  async managePolls(session, campId) {
    await delay();
    manager(session, campId);
    const order = { scheduled: 0, open: 1, closed: 2 } as const;
    const all = db()
      .polls.filter((p) => p.campId === campId)
      .map(managedPoll)
      .sort((a, b) => order[a.status] - order[b.status] || a.closesAt.localeCompare(b.closesAt));
    return { items: all, total: all.length };
  },

  async createFeedbackPoll(session, campId, input, key) {
    await delay();
    const m = manager(session, campId);
    return once(`${m.person.id}:${key}`, () => {
      const e = pollErrors(input);
      if (e.length) throw validation(e);
      for (const a of input.audience) if (a !== "all") audienceFrom(a, campId);
      const p: StoredPollT = {
        id: newId("fp"),
        campId,
        question: input.question.trim(),
        options: input.options.map((label, k) => ({ id: `o${k + 1}`, label: label.trim(), votes: 0 })),
        multiple: input.multiple,
        maxChoices: input.multiple ? input.maxChoices : undefined,
        anonymous: input.anonymous,
        allowVoteChange: input.allowVoteChange,
        resultsVisibility: input.resultsVisibility,
        opensD: 0,
        closesD: 0,
        opensAtIso: input.opensAt ?? new Date().toISOString(),
        closesAtIso: input.closesAt,
        myVotes: new Map(),
        version: 1,
        audience: input.audience,
      };
      db().polls.push(p);
      return managedPoll(p);
    });
  },

  async closeFeedbackPoll(session, campId, pollId, version) {
    await delay();
    manager(session, campId);
    const p = db().polls.find((x) => x.id === pollId && x.campId === campId);
    if (!p) throw notFound();
    if (pollStatus(p) === "closed") throw conflict("poll_closed", "This poll is already closed.");
    if (p.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This poll changed since you opened it.");
    p.closed = true;
    p.closedAt = new Date().toISOString();
    p.version += 1;
    return managedPoll(p);
  },

  async manageSurveys(session, campId) {
    await delay();
    manager(session, campId);
    const order = { draft: 0, scheduled: 1, open: 2, closed: 3 } as const;
    const all = db()
      .surveys.filter((s) => s.campId === campId)
      .map(managedSurvey)
      .sort((a, b) => order[a.status] - order[b.status] || a.closesAt.localeCompare(b.closesAt));
    return { items: all, total: all.length };
  },

  async createSurvey(session, campId, title, key) {
    await delay();
    const m = manager(session, campId);
    return once(`${m.person.id}:${key}`, () => {
      if (!len(title, 5, 120)) throw validation([{ field: "title", code: "length", message: "Give the survey a title of 5 to 120 characters." }]);
      const s: StoredSurveyT = { id: newId("fs"), campId, title: title.trim(), intro: "", anonymous: true, audience: { kind: "all" }, opensD: 1, closesD: 15, status: "draft", estimatedMinutes: 1, questions: [], version: 1 };
      db().surveys.push(s);
      return managedSurvey(s);
    });
  },

  async updateSurvey(session, campId, surveyId, input, version) {
    await delay();
    const m = manager(session, campId);
    const s = managedSurveyFor(surveyId, m);
    if (s.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Someone else edited this survey. We loaded their version; reapply your changes.");
    if (surveyStatus(s) === "closed") throw conflict("already_closed", "This survey is closed and can't be edited.");
    const locked = responseCount(s) > 0;
    if (locked && JSON.stringify(input.questions) !== JSON.stringify(s.questions)) throw conflict("questions_locked", "Questions are locked because residents have started answering. You can still change the close date.");
    if (s.status !== "draft" && input.anonymous !== s.anonymous) throw conflict("anonymity_locked", "Anonymity can't be changed after publishing.");
    const e = surveyErrors(input, s.status !== "draft");
    if (e.length) throw validation(e);
    s.title = input.title.trim();
    s.intro = input.intro.trim();
    s.anonymous = input.anonymous;
    s.audience = audienceFrom(input.audience, campId);
    s.opensAtIso = input.opensAt;
    s.closesAtIso = input.closesAt;
    s.questions = input.questions.map((q) => ({ ...q }));
    s.estimatedMinutes = Math.max(1, Math.ceil(s.questions.length / 2));
    s.version += 1;
    return managedSurvey(s);
  },

  async publishSurvey(session, campId, surveyId, version, key) {
    await delay();
    const m = manager(session, campId);
    return once(`${m.person.id}:${key}`, () => {
      const s = managedSurveyFor(surveyId, m);
      if (s.status !== "draft") throw conflict("already_published", "This survey is already published.");
      if (s.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Someone else edited this survey. We loaded their version; reapply your changes.");
      const t = surveyTimes(s);
      const e = surveyErrors({ title: s.title, intro: s.intro, anonymous: s.anonymous, audience: audienceKey(s.audience), opensAt: t.opensAt, closesAt: t.closesAt, questions: s.questions }, true);
      if (e.length) throw validation(e);
      s.status = "open";
      s.version += 1;
      return managedSurvey(s);
    });
  },

  async closeSurvey(session, campId, surveyId, version) {
    await delay();
    const m = manager(session, campId);
    const s = managedSurveyFor(surveyId, m);
    const st = surveyStatus(s);
    if (st === "closed") throw conflict("already_closed", "This survey is already closed.");
    if (st === "draft") throw conflict("not_published", "Drafts can't be closed. Delete the draft instead.");
    if (s.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "This survey changed since you opened it.");
    s.status = "closed";
    s.closesAtIso = new Date().toISOString();
    s.version += 1;
    return managedSurvey(s);
  },

  async deleteSurvey(session, campId, surveyId) {
    await delay();
    const m = manager(session, campId);
    const s = managedSurveyFor(surveyId, m);
    if (s.status !== "draft") throw conflict("not_draft", "Only draft surveys can be deleted.");
    db().surveys = db().surveys.filter((x) => x.id !== s.id);
  },

  async surveyResults(session, campId, surveyId) {
    await delay();
    const m = manager(session, campId);
    const s = managedSurveyFor(surveyId, m);
    if (s.status === "draft") throw conflict("not_published", "Results show once the survey is published.");
    return results(s);
  },

  async manageFeedbackSettings(session, campId) {
    await delay();
    const { settings: x } = manager(session, campId);
    return {
      voting: { voteType: x.voteType, unit: x.unit, maxOpenVotes: x.maxOpenVotes, allowVoteChange: x.allowVoteChange, allowSelfVote: x.allowSelfVote, closeOnStatuses: x.closeOnStatuses.filter((st): st is IdeaStatus => st !== "withdrawn") },
      moderation: { ...x.moderation },
      duplicateDetection: x.duplicateDetection,
      categories: [...x.categories],
      version: x.version,
    };
  },

  async saveFeedbackSettings(session, campId, input, version) {
    await delay();
    const m = manager(session, campId);
    const x = m.settings;
    if (x.version !== version) throw problem(412, "version_mismatch", "Changed elsewhere", "Someone else changed these settings. We loaded their version.");
    const e: FieldError[] = [];
    const max = input.voting.maxOpenVotes;
    if (max !== null && (!Number.isInteger(max) || max < 1 || max > 100)) e.push({ field: "maxOpenVotes", code: "range", message: "Enter 1 to 100, or leave blank for unlimited." });
    if (input.categories.length > 20 || input.categories.some((c) => !len(c, 2, 40))) e.push({ field: "categories", code: "length", message: "Each category needs 2 to 40 characters." });
    else if (!unique(input.categories)) e.push({ field: "categories", code: "unique", message: "Categories must be different." });
    if (e.length) throw validation(e);
    Object.assign(x, { ...input.voting, closeOnStatuses: [...input.voting.closeOnStatuses], moderation: { ...input.moderation }, duplicateDetection: input.duplicateDetection, categories: input.categories.map((c) => c.trim()), version: x.version + 1 });
    return this.manageFeedbackSettings(session, campId);
  },

  async audienceOptions(session, campId) {
    await delay();
    manager(session, campId);
    return {
      items: [
        { value: "all", label: "All residents", memberCount: ALL_RESIDENTS },
        ...store()
          .committees.filter((c) => c.campId === campId)
          .map((c) => ({ value: `committee:${c.id}`, label: c.name, memberCount: c.memberIds.length })),
      ],
    };
  },
};
