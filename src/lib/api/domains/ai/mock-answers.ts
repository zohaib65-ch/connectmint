// Connect AI mock: what each agent answers. Answers come only from this camp's data that the caller may see; anything
// that would act for the user comes back as a proposed action for them to confirm.

import "server-only";
import { aiFinanceRequests, aiHousehold, aiInsights, aiMeetings, aiOpenShifts, guideFacts } from "@/demo-data/ai";
import { seedGroups as groups } from "@/demo-data/groups";
import { guideSeed, type SeedArticle } from "@/demo-data/guide";
import { formatMoney } from "@/lib/format/money";
import { aiDb, citationFor, dayAt, type AiWho, type ExecKind } from "./mock-shared";
import type { AgentSlug, AiAction, AiChart, Citation, Grounding } from "./types";

export type Proposal = Omit<AiAction, "id" | "status" | "expiresAt"> & { exec: ExecKind; payload: Record<string, unknown> };
export type Composed = {
  text: string;
  citations: Citation[];
  grounding: Grounding;
  proposals: Proposal[];
  chart?: AiChart;
  failAfterWords?: number;
};

const words = (t: string): string[] => t.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const money = (w: AiWho, amountMinor: number) => formatMoney({ amountMinor, currency: w.camp.currency }, w.camp.locale);

/** Guide articles this caller may read (published, audience includes one of their roles). */
export function visibleArticles(w: AiWho): SeedArticle[] {
  const roles = w.membership.roles as string[];
  const sources = aiDb().sources;
  return guideSeed.filter(
    (a) =>
      a.campId === w.camp.id &&
      a.published &&
      (!a.audience || a.audience.some((r) => roles.includes(r))) &&
      sources.get(`src_${a.id}`)?.published === true,
  );
}

function guideAnswer(w: AiWho, text: string): Composed {
  const q = words(text);
  const articles = visibleArticles(w);
  const ids = new Set(articles.map((a) => a.id));
  const fact = guideFacts.find(
    (f) => ids.has(f.articleId) && f.keywords.some((k) => (k.includes(" ") ? text.toLowerCase().includes(k) : q.includes(k))),
  );
  if (fact) {
    const article = articles.find((a) => a.id === fact.articleId)!;
    return { text: fact.answer, citations: [citationFor(article, fact.excerpt)], grounding: "sourced", proposals: [] };
  }
  // Other camps: the article whose title and summary share the most words with the question.
  const scored = articles
    .map((a) => ({ a, score: words(`${a.title} ${a.summary}`).filter((x) => x.length > 3 && q.includes(x)).length }))
    .sort((x, y) => y.score - x.score);
  const best = scored[0];
  if (best && best.score > 0) {
    const first = best.a.blocks.find((b) => b.type === "paragraph");
    const extra = first && first.type === "paragraph" ? ` ${first.spans.map((s) => s.text).join("")}` : "";
    return { text: `${best.a.summary}${extra}`, citations: [citationFor(best.a, best.a.summary)], grounding: "sourced", proposals: [] };
  }
  return {
    text: `I couldn't find an official answer to this in ${w.camp.name}'s Camp Guide.`,
    citations: [],
    grounding: "no_authoritative_answer",
    proposals: [],
  };
}

function eventPlanner(w: AiWho, text: string): Composed {
  const budget = Number((/(?:budget|aed|sar|gbp|omr|usd|£|\$)\D{0,12}([\d,]{2,7})/i.exec(text)?.[1] ?? "").replace(/,/g, "")) || 0;
  const people = Number(/(\d{1,4})\s*(?:people|guests|residents|families|kids|children|adults)/i.exec(text)?.[1] ?? 0);
  const place = /\bat (?:the )?([a-z' ]{3,30}?)(?: on | for |,|\.|$)/i.exec(text)?.[1]?.trim();
  const when = /\bon ([a-z]+day|\d{1,2} [a-z]{3,9})/i.exec(text)?.[1];
  const missing = [!budget && "budget", !people && "how many people", !place && "the location", !when && "the date"].filter(
    Boolean,
  ) as string[];
  if (missing.length >= 3)
    return {
      text: `Tell me the budget, the audience, the location and the date, and I'll draft a proposal. For example: "Family movie night for 60 people at the clubhouse on Saturday, budget ${w.camp.currency} 1,500."`,
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  const title =
    /^(?:plan |organise |organize )?(?:a |an )?(.+?)(?: for | at | on |,)/i.exec(text)?.[1]?.replace(/^\w/, (c) => c.toUpperCase()) ??
    "Community event";
  const total = budget * 100;
  const share = (pct: number) => money(w, Math.round((total * pct) / 100));
  const volunteers = Math.max(2, Math.ceil((people || 40) / 20));
  const lines = [
    `Here's a first proposal for ${title.toLowerCase()}${place ? ` at the ${place}` : ""}${when ? ` on ${when}` : ""}${people ? ` for about ${people} people` : ""}.`,
    "",
    "Supplies",
    `- Food and drinks: ${budget ? share(45) : "about half the budget"}`,
    `- Decorations and signs: ${budget ? share(15) : "a small share"}`,
    `- Games and prizes: ${budget ? share(25) : "a quarter"}`,
    `- Contingency: ${budget ? share(15) : "keep some back"}`,
    "",
    "Agenda",
    "- 30 minutes: set-up and safety check",
    "- 2 hours: the event, with a welcome from the committee",
    "- 30 minutes: clear-up",
    "",
    `Staffing: ${volunteers} volunteers, plus one first-aider on site.`,
    missing.length ? `Still to decide: ${missing.join(", ")}.` : "Save it as a draft and you can finish the details in the event builder.",
  ];
  return {
    text: lines.join("\n"),
    citations: [],
    grounding: "not_applicable",
    proposals: [
      {
        kind: "event_draft",
        exec: "event_draft",
        category: "other",
        title: `Create event draft: ${title}`,
        details: [
          { label: "Title", value: title },
          ...(people ? [{ label: "Audience", value: `About ${people} people` }] : []),
          ...(place ? [{ label: "Location", value: place }] : []),
          ...(when ? [{ label: "Date", value: when }] : []),
          ...(budget ? [{ label: "Budget", value: money(w, total), money: { amountMinor: total, currency: w.camp.currency } }] : []),
        ],
        confirmLabel: "Create event draft",
        doneLabel: "Draft saved",
        payload: { title, description: lines.slice(2).join("\n"), budgetMinor: total, capacity: people || undefined, place },
      },
    ],
  };
}

function secretary(w: AiWho, text: string, transcriptOf?: string): Composed {
  const meeting =
    aiMeetings.find(
      (m) => m.campId === w.camp.id && (transcriptOf ? m.id === transcriptOf : text.toLowerCase().includes(m.title.toLowerCase())),
    ) ?? aiMeetings.find((m) => m.campId === w.camp.id);
  const sentences = (
    transcriptOf
      ? "We agreed the family day goes ahead on the 14th. Tobias will book the bouncy castle by Friday. Chidi to send the volunteer rota. We decided to cap tickets at 120. Ingrid will ask the school about chairs."
      : text
  )
    .split(/(?<=[.!?])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const decisions = sentences.filter((x) => /\b(agreed|decided|approved|voted)\b/i.test(x));
  const tasks = sentences.filter((x) => /\b(will|to send|to book|action|by (mon|tue|wed|thu|fri|sat|sun))/i.test(x));
  if (!decisions.length && !tasks.length)
    return {
      text: 'Paste your meeting notes, or transcribe the recording, and I\'ll pull out the decisions, tasks and follow-ups. Lines like "We agreed…" become decisions and "Sam will…" becomes a task.',
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  const name = meeting ? `${meeting.committeeName}: ${meeting.title}` : "your meeting";
  const body = [
    `Draft minutes for ${name}`,
    "",
    "Decisions",
    ...decisions.map((d) => `- ${d}`),
    "",
    "Tasks",
    ...tasks.map((t) => `- ${t}`),
    "",
    "Follow-ups",
    "- Share these minutes with members once the chair approves them.",
  ];
  return {
    text: body.join("\n"),
    citations: [],
    grounding: "not_applicable",
    proposals: [
      {
        kind: "minutes_draft",
        exec: "minutes_draft",
        category: "other",
        title: `Save as draft minutes: ${name}`,
        details: [
          { label: "Meeting", value: name },
          { label: "Decisions", value: String(decisions.length) },
          { label: "Status", value: "Draft, waiting for the chair to approve" },
        ],
        confirmLabel: "Save as draft minutes",
        doneLabel: "Draft saved",
        payload: { meetingId: meeting?.id, committeeId: meeting?.committeeId ?? "", body: body.join("\n") },
      },
      ...(tasks.length
        ? [
            {
              kind: "create_tasks",
              exec: "create_tasks" as const,
              category: "other" as const,
              title: `Create ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} from these minutes`,
              details: tasks.map((t, i) => ({ label: `Task ${i + 1}`, value: t })),
              confirmLabel: "Create tasks",
              doneLabel: "Tasks created",
              payload: { committeeId: meeting?.committeeId ?? "", tasks },
            },
          ]
        : []),
    ],
  };
}

function finance(w: AiWho, text: string): Composed {
  const pending = aiFinanceRequests.filter((r) => r.campId === w.camp.id && !aiDb().decidedRequests.has(r.id));
  const lower = text.toLowerCase();
  if (/(left|remaining|available|budget)/.test(lower) && !/approve/.test(lower)) {
    const r = aiFinanceRequests.find((x) => x.campId === w.camp.id);
    return {
      text: r
        ? `The ${r.committee} has ${money(w, r.availableMinor)} available after commitments this year. ${pending.length} ${pending.length === 1 ? "request is" : "requests are"} waiting for a decision.`
        : "I can't see any budgets you're allowed to read.",
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  }
  if (!pending.length)
    return { text: "Nothing is waiting for your decision right now.", citations: [], grounding: "not_applicable", proposals: [] };
  const target = pending.find((r) => lower.includes(r.title.toLowerCase().split(" ")[0]!)) ?? null;
  const list = target ? [target] : pending;
  return {
    text: [
      `${pending.length} ${pending.length === 1 ? "request is" : "requests are"} waiting for a decision:`,
      ...pending.map((r) => `- ${r.title} (${r.committee}), ${money(w, r.amountMinor)}, from ${r.requester}`),
      "",
      "I've prepared approvals below. Nothing is approved until you confirm.",
    ].join("\n"),
    citations: [],
    grounding: "not_applicable",
    proposals: list.map((r) => ({
      kind: "finance_approve",
      exec: "finance_approve" as const,
      category: "spending" as const,
      title: `Approve ${r.title.toLowerCase()}`,
      details: [
        { label: "Amount", value: money(w, r.amountMinor), money: { amountMinor: r.amountMinor, currency: w.camp.currency } },
        { label: "Committee", value: r.committee },
        { label: "Requested by", value: r.requester },
        {
          label: "Available after approval",
          value: money(w, r.availableMinor - r.amountMinor),
          money: { amountMinor: r.availableMinor - r.amountMinor, currency: w.camp.currency },
        },
      ],
      confirmLabel: "Approve request",
      doneLabel: "Request approved",
      payload: { requestId: r.id },
    })),
  };
}

function bus(w: AiWho, text: string): Composed {
  const lower = text.toLowerCase();
  if (/(emergency|late|delay|breakdown|broken down)/.test(lower)) {
    const canPost = w.access.permissions.some((p) => ["bus.coordinate", "admin.access", "notices.send"].includes(p.key));
    if (!canPost)
      return {
        text: "Only bus coordinators can post emergency notices. If something is wrong on the bus, call the camp security office.",
        citations: [],
        grounding: "not_applicable",
        proposals: [],
      };
    return {
      text: "Here's an emergency notice for Bus 1 families. It goes out as an urgent alert, so check the wording first.",
      citations: [],
      grounding: "not_applicable",
      proposals: [
        {
          kind: "emergency_notice",
          exec: "emergency_notice",
          category: "emergency_alert",
          title: "Post emergency notice: Bus 1 is running late",
          details: [
            { label: "Audience", value: "Bus 1 families and today's volunteers" },
            {
              label: "Message",
              value:
                "Bus 1 is running about 20 minutes late this afternoon. Children are safe on board. We'll update you when it leaves school.",
            },
          ],
          confirmLabel: "Post emergency notice",
          doneLabel: "Emergency notice posted",
          audience: "Bus 1 families",
          payload: {},
        },
      ],
    };
  }
  const db = aiDb();
  const open = aiOpenShifts.filter((s) => s.campId === w.camp.id && !db.claimedShifts.has(s.id));
  if (!open.length)
    return { text: "Every duty shift this week is covered. Thank you.", citations: [], grounding: "not_applicable", proposals: [] };
  const when = (s: (typeof open)[number]) =>
    new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: w.camp.timeZone }).format(
      new Date(dayAt(w.camp.timeZone, s.dayOffset, "12:00")),
    );
  return {
    text: [
      `${open.length} ${open.length === 1 ? "shift needs" : "shifts need"} volunteers this week:`,
      ...open.map((s) => `- ${s.label}, ${when(s)}: ${s.open} ${s.open === 1 ? "place" : "places"} left`),
    ].join("\n"),
    citations: [],
    grounding: "not_applicable",
    proposals: open.map((s) => ({
      kind: "shift_claim",
      exec: "shift_claim" as const,
      category: "other" as const,
      title: `Claim ${s.label.toLowerCase()}, ${when(s)}`,
      details: [
        { label: "Bus", value: s.bus },
        { label: "Day", value: when(s) },
        { label: "Places left", value: String(s.open) },
      ],
      confirmLabel: "Claim shift",
      doneLabel: "Shift claimed",
      payload: { shiftId: s.id },
    })),
  };
}

function household(w: AiWho, text: string): Composed {
  const lower = text.toLowerCase();
  const hh = aiHousehold[w.householdId ?? ""];
  const staff = hh?.staffName ?? "your staff member";
  const p = (x: Omit<Proposal, "kind">): Proposal => ({ ...x, kind: x.exec });
  if (/(off|leave|move|schedule|cover)/.test(lower))
    return {
      text: `While ${staff} is off on Thursday, I'd move the laundry and the floors to Friday morning, when the schedule has room.`,
      citations: [],
      grounding: "not_applicable",
      proposals: [
        p({
          exec: "staff_schedule",
          category: "staff_schedule",
          title: "Move Thursday's tasks to Friday",
          details: [
            { label: "Staff", value: staff },
            { label: "Change", value: "Laundry and floors move from Thursday to Friday morning" },
          ],
          confirmLabel: "Change schedule",
          doneLabel: "Schedule changed",
          payload: {},
        }),
      ],
    };
  if (/(hire|cook|nanny|driver|find a|invite)/.test(lower))
    return {
      text: `${hh?.candidate ?? "A verified listing"} matches what you asked for and has openings on weekday afternoons. I can send an invitation to work; nothing is agreed until they accept and you add them in HomeConnect.`,
      citations: [],
      grounding: "not_applicable",
      proposals: [
        p({
          exec: "hire_invite",
          category: "hiring",
          title: `Send an invitation to work to ${hh?.candidate.split(" (")[0] ?? "this person"}`,
          details: [
            { label: "Role", value: "Cook, part time" },
            { label: "Hours", value: "Weekday afternoons" },
          ],
          confirmLabel: "Send invitation",
          doneLabel: "Invitation sent",
          payload: {},
        }),
      ],
    };
  if (/(gate|code|key|address|share|send .* details)/.test(lower))
    return {
      text: `I've drafted a message to ${staff} with the access details. It shares private information, so check what's included before you send it.`,
      citations: [],
      grounding: "not_applicable",
      proposals: [
        p({
          exec: "share_private",
          category: "private_info",
          title: `Message ${staff} with house access details`,
          details: [{ label: "To", value: staff }],
          shares: { what: ["House access notes", hh?.gateNote ?? "Gate code"], with: staff },
          confirmLabel: "Send message",
          doneLabel: "Message sent",
          payload: {},
        }),
      ],
    };
  if (/(grocer|shopping|buy|list)/.test(lower))
    return {
      text: "Based on what you usually buy, here's this week's list: oats (1 kg), milk (4 l), eggs (a dozen), bananas (a bunch), rice (2 kg).",
      citations: [],
      grounding: "not_applicable",
      proposals: [
        p({
          exec: "grocery_list",
          category: "other",
          title: "Add 5 items to the grocery list",
          details: [{ label: "Items", value: "Oats, milk, eggs, bananas, rice" }],
          confirmLabel: "Add to groceries",
          doneLabel: "Groceries added",
          payload: {},
        }),
      ],
    };
  if (/(meal|dinner|lunch|menu|cook)/.test(lower))
    return {
      text: [
        "A simple plan for next week:",
        "- Sun: lentil soup and flatbread",
        "- Mon: grilled chicken and rice",
        "- Tue: vegetable pasta",
        "- Wed: fish tacos",
        "- Thu: leftovers night",
        "Add it as tasks and I'll put the cooking on the right days.",
      ].join("\n"),
      citations: [],
      grounding: "not_applicable",
      proposals: [
        p({
          exec: "hc_task",
          category: "other",
          title: "Add a task: prepare Sunday's lentil soup",
          details: [
            { label: "Assigned to", value: staff },
            { label: "When", value: "Tomorrow" },
          ],
          confirmLabel: "Create task",
          doneLabel: "Task created",
          payload: { title: "Prepare lentil soup and flatbread", assigneeId: hh?.staffId },
        }),
      ],
    };
  return {
    text: "I can plan meals, build a grocery list, set up tasks, cover a day off or help you find household staff. What do you need?",
    citations: [],
    grounding: "not_applicable",
    proposals: [],
  };
}

function welcome(w: AiWho, text: string): Composed {
  const lower = text.toLowerCase();
  const open = groups.filter((g) => g.campId === w.camp.id && g.visibility === "public" && !(w.person.id in g.members));
  if (/(group|club|join|meet people|friends)/.test(lower)) {
    if (!open.length)
      return {
        text: "You're already in every public group here. The Explore page lists committees you can join too.",
        citations: [],
        grounding: "not_applicable",
        proposals: [],
      };
    return {
      text: ["Public groups you can join:", ...open.map((g) => `- ${g.name}: ${g.description}`)].join("\n"),
      citations: [],
      grounding: "not_applicable",
      proposals: open
        .slice(0, 2)
        .map((g) => ({
          kind: "join_group",
          exec: "join_group" as const,
          category: "other" as const,
          title: `Join ${g.name}`,
          details: [{ label: "Group", value: g.name }],
          confirmLabel: "Join group",
          doneLabel: "Join request sent",
          payload: { groupId: g.id },
        })),
    };
  }
  const guide = guideAnswer(w, text);
  if (guide.grounding === "sourced") return guide;
  return {
    text: [
      "A good first week:",
      "- Read the Camp Guide pages on quiet hours and waste collection",
      "- Set your privacy and interests in My Account",
      "- Say hello in a public group",
      "- Check Events for what's on this month",
    ].join("\n"),
    citations: visibleArticles(w)
      .slice(0, 2)
      .map((a) => citationFor(a, a.summary)),
    grounding: "sourced",
    proposals: [],
  };
}

function insights(w: AiWho, text: string): Composed {
  const lower = text.toLowerCase();
  const data = aiInsights[w.camp.id];
  if (!data)
    return {
      text: `There isn't enough activity in ${w.camp.name} yet to answer that.`,
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  if (/(each house|per house|which household|by house|individual)/.test(lower))
    return {
      text: "I can't break figures down by house or person. Community Insights only shows camp-wide totals, and hides any group under 5 people.",
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  if (/every year|since we opened/.test(lower))
    return {
      text: "Event attendance by year: 2025 had 120 people at the summer barbecue, and 2026 so far has 140 across family day and quiz night. Earlier years",
      citations: [],
      grounding: "not_applicable",
      proposals: [],
      failAfterWords: 24,
    };
  if (/(maintenance|repair|request)/.test(lower)) {
    const top = [...data.maintenance].sort((a, b) => b.value - a.value)[0]!;
    return {
      text: `${top.label} is the busiest maintenance category this year with ${top.value} requests. The chart shows every category.`,
      citations: [],
      grounding: "not_applicable",
      proposals: [],
      chart: {
        type: "bar",
        title: "Maintenance requests by category this year",
        labels: data.maintenance.map((x) => x.label),
        series: [{ label: "Requests", data: data.maintenance.map((x) => x.value) }],
        format: "number",
      },
    };
  }
  if (/(bus|rider|ride)/.test(lower)) {
    const shown = data.busRiders.filter((x) => x.value >= 5);
    return {
      text: shown.length
        ? "Here are riders by weekday."
        : "Fewer than 5 children ride on each weekday, so I can't show the breakdown without identifying families. The term total is shown on the bus coordinator dashboard.",
      citations: [],
      grounding: "not_applicable",
      proposals: [],
    };
  }
  const peak = [...data.attendance].sort((a, b) => b.value - a.value)[0]!;
  return {
    text: `Event attendance peaked in ${peak.label} with ${peak.value} people, when the family day ran. The chart shows each month since July.`,
    citations: [],
    grounding: "not_applicable",
    proposals: [],
    chart: {
      type: "line",
      title: "Event attendance by month",
      labels: data.attendance.map((x) => x.label),
      series: [{ label: "People attending", data: data.attendance.map((x) => x.value) }],
      format: "number",
    },
  };
}

export function compose(w: AiWho, agent: AgentSlug, text: string, transcriptOf?: string): Composed {
  switch (agent) {
    case "camp-guide":
      return guideAnswer(w, text);
    case "event-planner":
      return eventPlanner(w, text);
    case "committee-secretary":
      return secretary(w, text, transcriptOf);
    case "finance-assistant":
      return finance(w, text);
    case "bus-duty":
      return bus(w, text);
    case "household":
      return household(w, text);
    case "welcome":
      return welcome(w, text);
    case "community-insights":
      return insights(w, text);
  }
}

/** Starter questions, built from this camp's own content. */
export function starterPrompts(w: AiWho, agent: AgentSlug): string[] {
  const articles = visibleArticles(w);
  const fact = (id: string) => articles.some((a) => a.id === id);
  switch (agent) {
    case "camp-guide": {
      const fromFacts = [
        fact("ga_elm_pool") && "What are the pool hours?",
        fact("ga_elm_quiet") && "When are quiet hours at the weekend?",
        fact("ga_elm_waste") && "Which day is recycling collected?",
      ].filter(Boolean) as string[];
      const fromTitles = articles.slice(0, 4).map((a) => `What does the "${a.title}" page say?`);
      return [...fromFacts, ...fromTitles, "Can I keep chickens in my garden?"].slice(0, 4);
    }
    case "event-planner":
      return [
        `Plan a family movie night for 60 people at the clubhouse on Saturday, budget ${w.camp.currency} 1,500`,
        `Plan a quiz night for 40 adults at the community room on Thursday, budget ${w.camp.currency} 800`,
      ];
    case "committee-secretary":
      return [
        ...aiMeetings.filter((m) => m.campId === w.camp.id).map((m) => `Draft minutes for ${m.title}`),
        "We agreed the family day goes ahead on the 14th. Tobias will book the bouncy castle by Friday.",
      ].slice(0, 4);
    case "finance-assistant":
      return ["What's waiting for my approval?", "How much is left in the Social committee budget?"];
    case "bus-duty":
      return ["Which duty shifts need volunteers this week?", "Post an emergency notice that Bus 1 is running late"];
    case "household": {
      const staff = aiHousehold[w.householdId ?? ""]?.staffName;
      return [
        "Plan meals for next week",
        "Build this week's grocery list",
        ...(staff ? [`${staff} is off on Thursday. Can you move the tasks?`, `Send ${staff} the gate code`] : []),
        "Find a part-time cook",
      ].slice(0, 4);
    }
    case "welcome":
      return [
        "What should I do in my first week?",
        "Which groups can I join?",
        ...(fact("ga_elm_waste") ? ["When are the bins collected?"] : []),
      ];
    case "community-insights":
      return [
        "How has event attendance changed since July?",
        "Which maintenance categories are busiest?",
        "How many children ride the bus each weekday?",
      ];
  }
}
