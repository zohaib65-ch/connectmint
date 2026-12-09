"use client";

// HCL-01 Household dashboard: actions, today's tasks by staff, staff check-ins, groceries to review, pending leave,
// this week's meals, recent recognition and (Premium) Household Assistant suggestions.

import { CheckIcon, ClipboardListIcon, PlusIcon, SearchIcon, ShoppingCartIcon, SparklesIcon, UserPlusIcon, UsersIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import type { ChecklistTemplate, HouseholdSummary, Occurrence } from "@/lib/api/domains/home-connect/types";
import { AskAssistantLink } from "@/features/ai";
import { assistantDecisionAction, reviewGroceriesAction } from "../actions";
import { addDays, attendanceBadge, fmtDate, fmtMoney, fmtRange, jobRoleLabel, leaveTypeLabel, MEALS, mealLabel, recognitionLabel, unitLabel, weekdayOf, weekdayShort } from "../labels";
import { HcLiveRefresh, newKey, PersonAvatar, useHcAction } from "./HcClient";
import { OccurrenceList } from "./TaskBits";
import { TaskFormDialog } from "./TaskForm";

type Ctx = { campId: string; hcBase: string; base: string; timeZone: string; householdId: string; manager: boolean; isAdmin: boolean };

export function HouseholdDashboard({ ctx, summary, templates }: { ctx: Ctx; summary: HouseholdSummary; templates: ChecklistTemplate[] }) {
  const online = useOnline();
  const { exec, busy } = useHcAction();
  const [adding, setAdding] = useState(false);
  const b = ctx.hcBase;
  const c = summary.counts;
  const hasStaff = summary.staff.length > 0;
  const manage = ctx.manager;

  const byStaff = new Map<string, { name: string; items: Occurrence[] }>();
  for (const o of summary.today) {
    const g = byStaff.get(o.assignee.id) ?? { name: o.assignee.name, items: [] };
    g.items.push(o);
    byStaff.set(o.assignee.id, g);
  }

  const review = (itemId: string, version: number, decision: "approve" | "reject") =>
    exec(`g:${itemId}`, () => reviewGroceriesAction({ campId: ctx.campId, key: newKey(), decisions: [{ itemId, version, decision }] }), { success: decision === "approve" ? "Approved" : "Not approved" });

  const days = Array.from({ length: 7 }, (_, i) => addDays(summary.weekStart, i));

  return (
    <div className="grid gap-6">
      <HcLiveRefresh householdIds={[ctx.householdId]} />
      {!online ? <OfflineBanner message="You’re offline. Showing your household as it was when you last loaded it. Changes need a connection." /> : null}

      <div className="flex flex-wrap gap-2">
        {manage ? (
          <ButtonLink href={`${b}/staff/new`} variant={hasStaff ? "outline" : "default"} className="min-h-11">
            <UserPlusIcon aria-hidden /> Add staff
          </ButtonLink>
        ) : (
          <Button variant="outline" className="min-h-11" disabled title="Only household managers can add staff.">
            <UserPlusIcon aria-hidden /> Add staff
          </Button>
        )}
        <Button className="min-h-11" variant={hasStaff ? "default" : "outline"} onClick={() => setAdding(true)} disabled={!online || !hasStaff} title={!hasStaff ? "Add a staff member first." : undefined}>
          <PlusIcon aria-hidden /> Add task
        </Button>
        <ButtonLink href={`${b}/groceries`} variant="outline" className="min-h-11">
          <ShoppingCartIcon aria-hidden /> Grocery list
        </ButtonLink>
        <ButtonLink href={`${ctx.base}/marketplace`} variant="outline" className="min-h-11">
          <SearchIcon aria-hidden /> Find staff
        </ButtonLink>
      </div>
      {!manage ? (
        <Alert>
          <AlertDescription>You’re a contributor. You can add tasks and grocery items; only household managers can add staff, decide leave or review groceries.</AlertDescription>
        </Alert>
      ) : null}

      {!hasStaff ? (
        <EmptyState
          icon={UsersIcon}
          title="No staff yet"
          description="Add a housekeeper, cook, driver or other staff member to assign tasks, checklists and grocery runs."
          action={
            manage ? (
              <ButtonLink href={`${b}/staff/new`} className="min-h-11">
                Add staff
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <StatGroup
          label="Today"
          stats={[
            { label: "Due today", value: c.dueToday, href: `${b}/tasks` },
            { label: "Awaiting check", value: c.awaitingVerification, href: `${b}/tasks?view=awaiting_verification` },
            { label: "Overdue", value: c.overdue, href: `${b}/tasks`, hint: c.overdue ? "Needs attention" : undefined },
            ...(c.groceryToReview !== undefined ? [{ label: "Groceries to review", value: c.groceryToReview, href: `${b}/groceries` }] : []),
            ...(c.leavePending !== undefined ? [{ label: "Leave to decide", value: c.leavePending, href: `${b}/attendance` }] : []),
          ]}
        />
      )}

      {summary.assistant.plan === "premium" ? (
        <SectionCard title="Household Assistant" action={<AskAssistantLink href={`${ctx.base}/assistant/household`} label="Open in Connect AI" />}>
          {summary.assistant.suggestions.length ? (
            <ItemGroup className="gap-2">
              {summary.assistant.suggestions.map((s) => (
                <Item key={s.id} variant="outline" className="flex-wrap sm:flex-nowrap">
                  <SparklesIcon aria-hidden className="size-5 text-brand" />
                  <ItemContent>
                    <ItemTitle>{s.title}</ItemTitle>
                    <ItemDescription>{s.detail}</ItemDescription>
                  </ItemContent>
                  <ItemActions className="w-full justify-end sm:w-auto">
                    <Button
                      size="sm"
                      className="min-h-11"
                      disabled={!online || busy !== null}
                      onClick={() => void exec(`a:${s.id}`, () => assistantDecisionAction({ campId: ctx.campId, key: newKey(), suggestionId: s.id, decision: "accept" }), { success: (d) => d.result ?? "Done" })}
                    >
                      {s.acceptLabel}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      disabled={!online || busy !== null}
                      onClick={() => void exec(`d:${s.id}`, () => assistantDecisionAction({ campId: ctx.campId, key: newKey(), suggestionId: s.id, decision: "dismiss" }), { success: "Dismissed" })}
                    >
                      Dismiss
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <p className="text-sm text-muted-foreground">No suggestions right now. The assistant looks at tasks, leave and groceries each morning.</p>
          )}
        </SectionCard>
      ) : (
        <Alert>
          <SparklesIcon aria-hidden />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>The Household Assistant suggests tasks, cover for leave and grocery top-ups. It’s part of the Premium plan.</span>
            {ctx.isAdmin ? (
              <ButtonLink href={`${ctx.base}/admin`} variant="outline" size="sm" className="min-h-11">
                Compare plans
              </ButtonLink>
            ) : null}
          </AlertDescription>
        </Alert>
      )}

      {hasStaff ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="grid gap-6 lg:col-span-2">
            <SectionCard
              title="Today’s tasks"
              action={
                <Link href={`${b}/tasks`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                  All tasks
                </Link>
              }
            >
              {byStaff.size ? (
                <div className="grid gap-5">
                  {[...byStaff.entries()].map(([id, g]) => (
                    <div key={id} className="grid gap-2">
                      <h3 className="text-sm font-semibold">
                        {g.name} <span className="font-normal text-muted-foreground">· {g.items.filter((o) => o.status === "completed" || o.status === "verified").length} of {g.items.length} done</span>
                      </h3>
                      <OccurrenceList items={g.items} ctx={{ campId: ctx.campId, detailBase: `${b}/tasks`, viewer: "household", online, today: summary.date }} people={summary.members} showAssignee={false} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon={ClipboardListIcon} title="Nothing due today" description="Tasks and checklists due today show here, grouped by staff member." className="border-0 p-4" />
              )}
            </SectionCard>

            <SectionCard
              title="Groceries to review"
              action={
                <Link href={`${b}/groceries`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                  Grocery manager
                </Link>
              }
            >
              {summary.groceries.toReview.length ? (
                <ItemGroup className="gap-2">
                  {summary.groceries.toReview.slice(0, 5).map((g) => (
                    <Item key={g.id} variant="outline" className="flex-wrap sm:flex-nowrap">
                      <ItemContent>
                        <ItemTitle>
                          {g.name} · {g.quantity} {unitLabel[g.unit]}
                          {g.priority === "urgent" ? <StatusBadge status="urgent" label="Urgent" size="sm" /> : null}
                        </ItemTitle>
                        <ItemDescription>
                          Requested by {g.requestedBy.name}
                          {g.estimatedCost ? ` · about ${fmtMoney(g.estimatedCost)}` : ""}
                        </ItemDescription>
                      </ItemContent>
                      {manage ? (
                        <ItemActions className="w-full justify-end sm:w-auto">
                          <Button size="sm" className="min-h-11" disabled={!online || busy !== null} onClick={() => void review(g.id, g.version, "approve")} aria-label={`Approve ${g.name}`}>
                            <CheckIcon aria-hidden /> Approve
                          </Button>
                          <Button size="sm" variant="outline" className="min-h-11" disabled={!online || busy !== null} onClick={() => void review(g.id, g.version, "reject")} aria-label={`Don’t approve ${g.name}`}>
                            <XIcon aria-hidden /> Reject
                          </Button>
                        </ItemActions>
                      ) : null}
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <p className="text-sm text-muted-foreground">No grocery requests waiting.</p>
              )}
              {summary.groceries.activeLists.length ? (
                <ul className="mt-4 grid gap-1 text-sm">
                  {summary.groceries.activeLists.map((l) => (
                    <li key={l.id}>
                      <Link href={`${b}/groceries?tab=lists&list=${l.id}`} className="underline-offset-4 hover:underline">
                        {l.title}
                      </Link>{" "}
                      <span className="text-muted-foreground">
                        · {l.shopper.name} · {l.bought} of {l.total} bought
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </SectionCard>

            <SectionCard
              title="This week’s meals"
              action={
                <Link href={`${b}/meals`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                  Meal plan
                </Link>
              }
            >
              {summary.week.length ? (
                <ul className="grid gap-2 sm:grid-cols-7">
                  {days.map((d) => {
                    const entries = summary.week.filter((e) => e.date === d && e.title).sort((x, y) => MEALS.indexOf(x.meal) - MEALS.indexOf(y.meal));
                    return (
                      <li key={d} className={`rounded-control border p-2 text-sm ${d === summary.date ? "border-brand" : ""}`}>
                        <p className="font-medium">
                          {weekdayShort[weekdayOf(d)]} <span className="text-muted-foreground">{Number(d.slice(8))}</span>
                        </p>
                        {entries.length ? (
                          entries.map((e) => (
                            <p key={e.id} className="text-muted-foreground">
                              <span className="sr-only">{mealLabel[e.meal]}: </span>
                              {e.title}
                            </p>
                          ))
                        ) : (
                          <p className="text-muted-foreground">No meals</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No meals planned this week.</p>
              )}
            </SectionCard>
          </div>

          <div className="grid content-start gap-6">
            <SectionCard
              title="Today’s check-ins"
              action={
                <Link href={`${b}/attendance`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                  Log
                </Link>
              }
            >
              <ItemGroup className="gap-2">
                {summary.staff.map((s) => {
                  const a = attendanceBadge[s.attendance];
                  return (
                    <Item key={s.person.id} size="sm" className="px-0">
                      <PersonAvatar person={s.person} />
                      <ItemContent>
                        <ItemTitle>
                          <Link href={`${b}/people/${s.person.id}`} className="underline-offset-4 hover:underline">
                            {s.person.name}
                          </Link>
                        </ItemTitle>
                        <ItemDescription>
                          {s.jobTitle ?? jobRoleLabel[s.jobRole]}
                          {s.scheduledToday ? ` · ${s.scheduledToday.start}–${s.scheduledToday.end}` : ""}
                        </ItemDescription>
                      </ItemContent>
                      <StatusBadge status={a.status} label={a.label} size="sm" />
                    </Item>
                  );
                })}
              </ItemGroup>
            </SectionCard>

            <SectionCard title="Leave to decide">
              {summary.leavePending.length ? (
                <ul className="grid gap-3 text-sm">
                  {summary.leavePending.map((l) => (
                    <li key={l.id}>
                      <p className="font-medium">{l.staff.name}</p>
                      <p className="text-muted-foreground">
                        {leaveTypeLabel[l.type]} · {fmtRange(l.startDate, l.endDate)}
                      </p>
                      {manage ? (
                        <Link href={`${b}/attendance?tab=leave&leave=${l.id}`} className="font-medium text-brand underline-offset-4 hover:underline">
                          Review
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No leave requests waiting.</p>
              )}
            </SectionCard>

            <SectionCard
              title="Recent recognition"
              action={
                <Link href={`${b}/recognition`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                  Give recognition
                </Link>
              }
            >
              {summary.recentRecognition.length ? (
                <ul className="grid gap-3 text-sm">
                  {summary.recentRecognition.map((r) => (
                    <li key={r.id}>
                      <p className="font-medium">
                        {recognitionLabel[r.kind]} for {r.staff.name}
                      </p>
                      <p className="line-clamp-2 text-muted-foreground">“{r.message}”</p>
                      <p className="text-xs text-muted-foreground">
                        {r.givenBy.name} · {fmtDate(r.createdAt.slice(0, 10), "dayMonth")}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No recognition yet. A short thank-you goes a long way.</p>
              )}
            </SectionCard>
          </div>
        </div>
      ) : null}

      {adding ? (
        <TaskFormDialog open={adding} onOpenChange={setAdding} campId={ctx.campId} timeZone={ctx.timeZone} today={summary.date} people={summary.members} templates={templates} />
      ) : null}
    </div>
  );
}
