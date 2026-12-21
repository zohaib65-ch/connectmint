// Business Dashboard (M4 module 1): the daily overview. Owners, admins and managers get the owner widgets (staff on
// duty, open tasks, pending approvals, client bookings, unread messages, upcoming shifts, invoice status and
// operational alerts); a finance officer gets money first; employees and contractors get "My day"; a Customer Portal
// user gets their own bookings and invoices. Each block comes from the server only when the role and plan allow it.

import Link from "next/link";
import { CalendarPlusIcon, CircleAlertIcon, ClockIcon, InfoIcon, ListPlusIcon, MessageSquareIcon, ReceiptIcon, TriangleAlertIcon, UserPlusIcon, UsersRoundIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup, type Stat } from "@/components/shared/data/StatGroup";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { fmtDate } from "@/features/home-connect/labels";
import { formatMoney } from "@/lib/format/money";
import type { Business, BusinessBooking, BusinessDashboard, BusinessShift } from "@/lib/api/domains/businesses/types";
import { bookingBadge, can, invoiceBadge, leaveBadge, leaveKindLabel, moduleOn, taskBadge, trainingBadge } from "../labels";
import { locationName, PlanStatusBadge, RoleBadge } from "./BusinessBits";
import { LeaveDecisionButtons } from "./TeamScreens";

function ShiftList({ b, shifts, empty }: { b: Business; shifts: BusinessShift[]; empty: { title: string; description: string } }) {
  if (!shifts.length) return <EmptyState icon={ClockIcon} title={empty.title} description={empty.description} />;
  return (
    <ItemGroup>
      {shifts.map((s) => (
        <Item key={s.id} size="sm" className="px-0">
          <ItemContent>
            <ItemTitle>{s.memberName}</ItemTitle>
            <ItemDescription>
              {s.role} · {locationName(b, s.locationId)}
            </ItemDescription>
          </ItemContent>
          <ItemActions className="text-sm text-muted-foreground">
            <DateText value={s.start} format="date" timeZone={b.timeZone} className="hidden sm:inline" />
            <DateText value={s.start} end={s.end} format="timeRange" timeZone={b.timeZone} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

function BookingList({ b, bookings, staffView = false }: { b: Business; bookings: BusinessBooking[]; staffView?: boolean }) {
  return (
    <ItemGroup>
      {bookings.map((x) => (
        <Item key={x.id} size="sm" className="px-0">
          <ItemContent>
            <ItemTitle>
              <DateText value={x.start} end={x.end} format="timeRange" timeZone={b.timeZone} className="text-muted-foreground" /> {staffView ? x.clientName : x.service}
            </ItemTitle>
            <ItemDescription>
              {staffView ? x.service : x.clientName} · {locationName(b, x.locationId)}
              {x.staff ? ` · ${x.staff.name}` : " · Nobody assigned"}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <StatusBadge size="sm" {...bookingBadge[x.status]} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

const toneIcon = { info: InfoIcon, attention: TriangleAlertIcon, danger: CircleAlertIcon } as const;

export function BusinessDashboardScreen({ business: b, data: d }: { business: Business; data: BusinessDashboard }) {
  const base = `/business/${b.slug}`;
  const where = d.locationId ? locationName(b, d.locationId) : b.locations.length > 1 ? "all your locations" : (b.locations[0]?.name ?? "");
  const header = (
    <PageHeader
      title={b.viewer.role === "customer" ? `Welcome, ${b.viewer.name.split(" ")[0]}` : b.name}
      description={`Daily overview for ${fmtDate(d.today, "long")}${where ? `, ${where}` : ""}.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <RoleBadge role={b.viewer.role} />
          {can(b, "billing.manage") ? <PlanStatusBadge subscription={b.subscription} /> : null}
        </div>
      }
    />
  );

  // ---- Customer Portal --------------------------------------------------------------------------------------------
  if (b.viewer.role === "customer") {
    if (!d.portal)
      return (
        <>
          {header}
          <EmptyState icon={UsersRoundIcon} title="Your account isn’t linked to a client yet" description={`Ask ${b.name} to link your login to your company. Your bookings and invoices then show here.`} />
        </>
      );
    const upcoming = d.portal.bookings.filter((x) => x.start >= new Date().toISOString() && x.status !== "cancelled");
    const past = d.portal.bookings.filter((x) => !upcoming.includes(x));
    return (
      <div className="space-y-6">
        {header}
        <p className="text-muted-foreground">
          You’re signed in to {b.name}’s Customer Portal for {d.portal.client.name}. You see only your own bookings and invoices.
        </p>
        <div className="grid gap-6 xl:grid-cols-2">
          <SectionCard title="Upcoming visits">
            {upcoming.length ? <BookingList b={b} bookings={upcoming} /> : <EmptyState icon={CalendarPlusIcon} title="No visits booked" description={`When ${b.name} books a visit for you, it shows here.`} />}
          </SectionCard>
          <SectionCard title="Invoices">
            {d.portal.invoices.length ? (
              <ItemGroup>
                {d.portal.invoices.map((i) => (
                  <Item key={i.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{i.number}</ItemTitle>
                      <ItemDescription>
                        Issued {fmtDate(i.issuedOn, "dayMonth")} · due {fmtDate(i.dueOn, "dayMonth")}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <MoneyText value={i.amount} />
                      <StatusBadge size="sm" {...invoiceBadge[i.status]} />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState icon={ReceiptIcon} title="No invoices yet" description="Invoices you’re sent show here, with what’s paid and what’s due." />
            )}
          </SectionCard>
        </div>
        {past.length ? (
          <SectionCard title="Past visits">
            <BookingList b={b} bookings={past.slice(0, 10)} />
          </SectionCard>
        ) : null}
      </div>
    );
  }

  // ---- Employee / contractor: My day ------------------------------------------------------------------------------
  if (d.mine) {
    const m = d.mine;
    return (
      <div className="space-y-6">
        {header}
        <StatGroup
          label="My day"
          stats={[
            ...(moduleOn(b, "scheduling") ? [{ label: "Next shift", value: m.shifts[0] ? fmtDate(m.shifts[0].start.slice(0, 10), "dayMonth") : "None", href: `${base}/schedule`, hint: m.shifts[0] ? locationName(b, m.shifts[0].locationId) : "No shifts planned" }] : []),
            ...(moduleOn(b, "tasks") ? [{ label: "My open tasks", value: m.tasks.length, href: `${base}/tasks` }] : []),
            { label: "Training to do", value: m.training.length, href: `${base}/team/${b.viewer.memberId}?tab=training` },
            ...(d.unread ? [{ label: "Unread messages", value: d.unread.total, href: `${base}/messages` }] : []),
          ]}
        />
        <div className="grid gap-6 xl:grid-cols-2">
          {moduleOn(b, "scheduling") ? (
            <SectionCard
              title="My shifts"
              action={
                <ButtonLink href={`${base}/schedule/clock`} size="sm">
                  Clock in or out
                </ButtonLink>
              }
            >
              <ShiftList b={b} shifts={m.shifts} empty={{ title: "No shifts planned", description: "When your manager plans your shifts, they show here." }} />
            </SectionCard>
          ) : null}
          {moduleOn(b, "tasks") ? (
            <SectionCard title="My tasks" action={<ButtonLink href={`${base}/tasks`} size="sm" variant="outline">All my tasks</ButtonLink>}>
              {m.tasks.length ? (
                <ItemGroup>
                  {m.tasks.map((t) => (
                    <Item key={t.id} size="sm" className="px-0">
                      <ItemContent>
                        <ItemTitle>{t.title}</ItemTitle>
                        <ItemDescription>
                          {locationName(b, t.locationId)}
                          {t.dueOn ? ` · due ${fmtDate(t.dueOn, "dayMonth")}` : ""}
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <StatusBadge size="sm" {...taskBadge[t.status]} />
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <EmptyState icon={ListPlusIcon} title="Nothing assigned to you" description="Tasks your manager gives you show here." />
              )}
            </SectionCard>
          ) : null}
          <SectionCard title="My leave" action={<ButtonLink href={`${base}/team/${b.viewer.memberId}?tab=leave`} size="sm" variant="outline">Request leave</ButtonLink>}>
            {m.leave.length ? (
              <ItemGroup>
                {m.leave.map((l) => (
                  <Item key={l.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{leaveKindLabel[l.kind]}</ItemTitle>
                      <ItemDescription>
                        {fmtDate(l.from, "dayMonth")}
                        {l.to !== l.from ? ` to ${fmtDate(l.to, "dayMonth")}` : ""} · {l.days} {l.days === 1 ? "day" : "days"}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <StatusBadge size="sm" {...leaveBadge[l.status]} />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState icon={ClockIcon} title="No leave booked" description="Request time off here; your manager approves it." />
            )}
          </SectionCard>
          <SectionCard title="My training">
            {m.training.length ? (
              <ItemGroup>
                {m.training.map((t) => (
                  <Item key={t.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{t.course}</ItemTitle>
                      <ItemDescription>{t.dueOn ? `Due ${fmtDate(t.dueOn, "dayMonth")}` : "No due date"}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <StatusBadge size="sm" {...trainingBadge[t.status]} />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState icon={ClockIcon} title="You’re up to date" description="New courses your manager assigns show here." />
            )}
          </SectionCard>
        </div>
      </div>
    );
  }

  // ---- Owner, admin, manager, finance -----------------------------------------------------------------------------
  const k = d.kpis;
  const stats: Stat[] = [
    ...(k.revenueThisMonth ? [{ label: "Revenue this month", value: formatMoney(k.revenueThisMonth), href: `${base}/finance`, hint: k.revenueLastMonth ? `Last month ${formatMoney(k.revenueLastMonth)}` : undefined }] : []),
    ...(k.bookingsThisWeek !== null ? [{ label: "Bookings next 7 days", value: k.bookingsThisWeek, href: `${base}/bookings` }] : []),
    ...(d.onDuty ? [{ label: "Staff on duty", value: d.onDuty.length, href: `${base}/team?tab=shifts`, hint: k.utilisation !== null ? `${k.utilisation}% of shift hours booked today` : undefined }] : []),
    ...(d.openTasks && k.taskCompletion !== null ? [{ label: "Tasks done", value: `${k.taskCompletion}%`, href: `${base}/tasks` }] : []),
    ...(d.approvals ? [{ label: "Pending approvals", value: d.approvals.leave.length + d.approvals.swaps + d.approvals.timesheets + d.approvals.reviews, href: d.approvals.leave.length ? `${base}/team?tab=leave` : d.approvals.swaps ? `${base}/schedule/swaps` : d.approvals.timesheets ? `${base}/schedule/timesheets` : `${base}/tasks?status=review` }] : []),
    ...(d.unread ? [{ label: "Unread messages", value: d.unread.total, href: `${base}/messages` }] : []),
  ];
  const quick = [
    ...(moduleOn(b, "tasks") && can(b, "tasks.manage") ? [{ href: `${base}/tasks?new=1`, label: "Add task", icon: ListPlusIcon }] : []),
    ...(moduleOn(b, "bookings") && can(b, "bookings.manage") ? [{ href: `${base}/bookings?new=1`, label: "New booking", icon: CalendarPlusIcon }] : []),
    ...(can(b, "members.manage") ? [{ href: `${base}/team?invite=1`, label: "Invite someone", icon: UserPlusIcon }] : []),
  ];
  const nothing = !stats.length && !d.alerts.length && !d.bookingsByDay && !d.revenueByMonth;

  return (
    <div className="space-y-6">
      {header}
      {quick.length ? (
        <div role="group" aria-label="Quick actions" className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <ButtonLink key={q.href} href={q.href} variant="outline" className="min-h-11">
              <q.icon aria-hidden />
              {q.label}
            </ButtonLink>
          ))}
        </div>
      ) : null}

      {d.alerts.length ? (
        <section aria-labelledby="ops-alerts" className="space-y-2">
          <h2 id="ops-alerts" className="text-base font-semibold text-primary">
            Operational alerts
          </h2>
          <ul className="grid gap-2 lg:grid-cols-2">
            {d.alerts.map((a) => {
              const Icon = toneIcon[a.tone];
              return (
                <li key={a.id}>
                  <Alert variant={a.tone === "danger" ? "destructive" : "default"} className="h-full">
                    <Icon aria-hidden />
                    <AlertTitle>
                      <Link href={a.href} className="underline-offset-4 hover:underline">
                        {a.title}
                      </Link>
                    </AlertTitle>
                    <AlertDescription>{a.detail}</AlertDescription>
                  </Alert>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {stats.length ? <StatGroup stats={stats} label="KPI summary" /> : null}

      {nothing ? <EmptyState icon={InfoIcon} title="Nothing to show for your role yet" description="Switch on modules in Settings, or ask an admin what your role includes." /> : null}

      <div className="grid gap-6 xl:grid-cols-2">
        {d.bookingsByDay ? (
          <ChartCard
            title="Bookings, next 7 days"
            description="Confirmed and requested client bookings each day."
            state={d.bookingsByDay.some((x) => x.count) ? "ready" : "empty"}
            copy={{ empty: { title: "No bookings this week", description: "Bookings you add show here by day." } }}
          >
            <AppChart
              type="bar"
              labels={d.bookingsByDay.map((x) => fmtDate(x.date, "weekday").slice(0, 3))}
              datasets={[{ label: "Bookings", data: d.bookingsByDay.map((x) => x.count) }]}
              ariaLabel={`Bookings per day: ${d.bookingsByDay.map((x) => `${fmtDate(x.date, "dayMonth")} ${x.count}`).join(", ")}`}
              height={220}
            />
          </ChartCard>
        ) : null}
        {d.revenueByMonth ? (
          <ChartCard
            title="Revenue, last 6 months"
            description="Paid client invoices by month."
            state={d.revenueByMonth.some((x) => x.amountMinor) ? "ready" : "empty"}
            copy={{ empty: { title: "No paid invoices yet", description: "Revenue shows once clients pay their invoices." } }}
          >
            <AppChart
              type="line"
              format={{ kind: "money", currency: b.currency }}
              labels={d.revenueByMonth.map((x) => fmtDate(`${x.month}-01`, "dayMonth").split(" ")[1] ?? x.month)}
              datasets={[{ label: "Revenue", data: d.revenueByMonth.map((x) => x.amountMinor) }]}
              ariaLabel={`Revenue by month: ${d.revenueByMonth.map((x) => `${x.month} ${formatMoney({ amountMinor: x.amountMinor, currency: b.currency })}`).join(", ")}`}
              height={220}
            />
          </ChartCard>
        ) : null}

        {d.onDuty ? (
          <SectionCard title="Staff on duty now" action={<ButtonLink href={`${base}/team?tab=shifts`} size="sm" variant="outline">All shifts</ButtonLink>}>
            <ShiftList b={b} shifts={d.onDuty} empty={{ title: "Nobody is on shift right now", description: d.upcomingShifts?.[0] ? `The next shift starts ${fmtDate(d.upcomingShifts[0].start.slice(0, 10), "weekday")} with ${d.upcomingShifts[0].memberName}.` : "Plan shifts so you can see who is working." }} />
          </SectionCard>
        ) : null}
        {d.upcomingShifts ? (
          <SectionCard title="Upcoming shifts">
            <ShiftList b={b} shifts={d.upcomingShifts} empty={{ title: "No shifts coming up", description: "Shifts planned for the next week show here." }} />
          </SectionCard>
        ) : null}

        {d.openTasks ? (
          <SectionCard title="Open tasks" action={<ButtonLink href={`${base}/tasks`} size="sm" variant="outline">All tasks</ButtonLink>}>
            {d.openTasks.length ? (
              <ItemGroup>
                {d.openTasks.map((t) => (
                  <Item key={t.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{t.title}</ItemTitle>
                      <ItemDescription>
                        {t.assignee?.name ?? "Unassigned"} · {locationName(b, t.locationId)}
                        {t.dueOn ? ` · due ${fmtDate(t.dueOn, "dayMonth")}` : ""}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {t.dueOn && t.dueOn < d.today ? <StatusBadge size="sm" status="overdue" /> : <StatusBadge size="sm" {...taskBadge[t.status]} />}
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState icon={ListPlusIcon} title="No open tasks" description="Everything is done. New tasks show here." />
            )}
          </SectionCard>
        ) : null}

        {d.approvals ? (
          <SectionCard title="Pending approvals" action={<ButtonLink href={`${base}/team?tab=leave`} size="sm" variant="outline">All leave</ButtonLink>}>
            {d.approvals.swaps || d.approvals.timesheets || d.approvals.reviews ? (
              <ul className="mb-3 flex flex-wrap gap-2">
                {d.approvals.swaps ? (
                  <li>
                    <ButtonLink href={`${base}/schedule/swaps`} size="sm" variant="outline">
                      {d.approvals.swaps} shift swap{d.approvals.swaps === 1 ? "" : "s"}
                    </ButtonLink>
                  </li>
                ) : null}
                {d.approvals.timesheets ? (
                  <li>
                    <ButtonLink href={`${base}/schedule/timesheets`} size="sm" variant="outline">
                      {d.approvals.timesheets} timesheet{d.approvals.timesheets === 1 ? "" : "s"}
                    </ButtonLink>
                  </li>
                ) : null}
                {d.approvals.reviews ? (
                  <li>
                    <ButtonLink href={`${base}/tasks?status=review`} size="sm" variant="outline">
                      {d.approvals.reviews} finished task{d.approvals.reviews === 1 ? "" : "s"}
                    </ButtonLink>
                  </li>
                ) : null}
              </ul>
            ) : null}
            {d.approvals.leave.length ? (
              <ItemGroup>
                {d.approvals.leave.map((l) => (
                  <Item key={l.id} size="sm" className="flex-wrap px-0">
                    <ItemContent>
                      <ItemTitle>
                        {l.memberName}: {leaveKindLabel[l.kind].toLowerCase()}
                      </ItemTitle>
                      <ItemDescription>
                        {fmtDate(l.from, "dayMonth")}
                        {l.to !== l.from ? ` to ${fmtDate(l.to, "dayMonth")}` : ""} · {l.days} {l.days === 1 ? "day" : "days"}
                        {l.note ? ` · ${l.note}` : ""}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <LeaveDecisionButtons businessId={b.id} leave={l} />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <p className="text-sm text-muted-foreground">No leave requests waiting.</p>
            )}
          </SectionCard>
        ) : null}

        {d.bookingsToday ? (
          <SectionCard title="Client bookings today" action={<ButtonLink href={`${base}/bookings`} size="sm" variant="outline">All bookings</ButtonLink>}>
            {d.bookingsToday.length ? <BookingList b={b} bookings={d.bookingsToday} /> : <EmptyState icon={CalendarPlusIcon} title="No bookings today" description="Today’s client visits and jobs show here." />}
          </SectionCard>
        ) : null}

        {d.invoiceStatus ? (
          <SectionCard title="Invoice status" action={<ButtonLink href={`${base}/finance`} size="sm" variant="outline">Finance</ButtonLink>}>
            <ItemGroup>
              {d.invoiceStatus.map((s) => (
                <Item key={s.status} size="sm" render={<Link href={`${base}/finance?status=${s.status}`} />} className="px-0">
                  <ItemContent>
                    <ItemTitle>
                      <StatusBadge size="sm" {...invoiceBadge[s.status]} />
                      {s.status === "paid" ? <span className="text-sm text-muted-foreground">this month</span> : null}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions className="gap-3 text-sm">
                    <span className="text-muted-foreground tabular">
                      {s.count} {s.count === 1 ? "invoice" : "invoices"}
                    </span>
                    <MoneyText value={s.amount} emphasis />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </SectionCard>
        ) : null}

        {d.unread ? (
          <SectionCard title="Unread messages" action={<ButtonLink href={`${base}/messages`} size="sm" variant="outline">Messages</ButtonLink>}>
            {d.unread.threads.length ? (
              <ItemGroup>
                {d.unread.threads.map((t) => (
                  <Item key={t.id} size="sm" render={<Link href={`${base}/messages?thread=${t.id}`} />} className="px-0">
                    <ItemContent>
                      <ItemTitle>{t.title}</ItemTitle>
                      <ItemDescription className="line-clamp-1">{t.lastBody}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <StatusBadge size="sm" status="open" label={`${t.unread} new`} />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            ) : (
              <EmptyState icon={MessageSquareIcon} title="You’re all caught up" description="New messages from your team show here." />
            )}
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
