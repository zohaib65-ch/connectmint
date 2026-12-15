"use client";

// M3 Batch 4 Staff workspace screens of the staff member's own: Messages (only with family members whose role
// includes "Message staff") and Profile (their own employment record; pay, documents and the household's private
// notes are not shown here).

import { useState } from "react";
import { MessageSquareIcon, SendIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Textarea } from "@/components/ui/textarea";
import { useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { employmentTypeLabel, fmtDate, jobRoleLabel, weekdayLong } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { StaffSelfProfile, StaffThread } from "@/lib/api/domains/households/types";
import { sendStaffSelfMessageAction } from "../actions";
import { roleLabel, workplaceBadge } from "../labels";

export function StaffMessagesScreen({ householdId, householdName, thread }: { householdId: string; householdName: string; thread: StaffThread }) {
  const online = useOnline();
  const { run, pending, errors } = useAdminWrite();
  const [body, setBody] = useState("");
  const [key, setKey] = useState(newKey);
  const to = thread.employers.map((e) => `${e.name} (${roleLabel[e.role]})`).join(", ");
  const send = async () => {
    const r = await run(() => sendStaffSelfMessageAction(householdId, body, key));
    if (r) {
      setBody("");
      setKey(newKey());
    }
  };
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing messages as they were when you last loaded them. Sending needs a connection." /> : null}
      <SectionCard title={`Messages with ${householdName}`}>
        <p className="mb-4 text-sm text-muted-foreground">{thread.employers.length ? `Your messages go to ${to}. Only people allowed to message staff can read them.` : "Nobody in this household can receive staff messages yet."}</p>
        {thread.messages.length === 0 ? (
          <EmptyState icon={MessageSquareIcon} title="No messages yet" description="Ask a question about today’s work or let them know you’re running late." className="border-0" />
        ) : (
          <ol className="space-y-3" aria-label="Messages">
            {thread.messages.map((m) => (
              <li key={m.id} className={m.mine ? "ml-auto max-w-[85%] rounded-card bg-secondary p-3" : "max-w-[85%] rounded-card border bg-card p-3"}>
                <p className="text-xs text-muted-foreground">
                  {m.mine ? "You" : m.from.name} · {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(m.at))}
                </p>
                <p className="whitespace-pre-wrap">{m.body}</p>
              </li>
            ))}
          </ol>
        )}
        {thread.employers.length ? (
          <div className="mt-4 space-y-2">
            <Textarea aria-label={`Message ${householdName}`} aria-invalid={!!errors.body} value={body} maxLength={2000} rows={3} onChange={(e) => setBody(e.target.value)} placeholder="Write a message" />
            {errors.body ? <p className="text-sm text-destructive">{errors.body}</p> : null}
            <SubmitButton pending={pending} disabled={!online || !body.trim()} onClick={send}>
              <SendIcon aria-hidden />
              Send
            </SubmitButton>
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}

export function StaffProfileScreen({ profile: p }: { profile: StaffSelfProfile }) {
  const w = p.workplace;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SectionCard title="My work" action={<StatusBadge size="sm" {...workplaceBadge[w.status]} />}>
        <MetaList
          items={[
            { label: "Household", value: w.name },
            { label: "Role", value: w.jobTitle ? `${w.jobTitle} (${jobRoleLabel[w.jobRole]})` : jobRoleLabel[w.jobRole] },
            { label: "Employment", value: employmentTypeLabel[w.employmentType] },
            { label: "Started", value: fmtDate(p.startDate, "long") },
            { label: "Where", value: p.properties.map((x) => `${x.name}, ${x.city}`).join("; ") || "—" },
            ...(p.email ? [{ label: "Email", value: p.email }] : []),
            ...(p.phone ? [{ label: "Phone", value: p.phone }] : []),
            { label: "Can message", value: p.employers.map((e) => `${e.name} (${roleLabel[e.role]})`).join(", ") || "Nobody yet" },
          ]}
        />
        <p className="mt-3 text-sm text-muted-foreground">To change your details or pay, message your employer. Pay is kept in the household’s payroll.</p>
      </SectionCard>
      <SectionCard title="Working hours">
        {p.schedule.length ? (
          <ItemGroup>
            {p.schedule.map((d) => (
              <Item key={d.weekday} size="sm" className="px-0">
                <ItemContent>
                  <ItemTitle>{weekdayLong[d.weekday]}</ItemTitle>
                </ItemContent>
                <ItemActions className="tabular">
                  {d.start}–{d.end}
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ) : (
          <p className="text-sm text-muted-foreground">No regular hours set. Your employer adds them on your staff profile.</p>
        )}
      </SectionCard>
    </div>
  );
}
