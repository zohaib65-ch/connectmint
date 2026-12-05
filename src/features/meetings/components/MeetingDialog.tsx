"use client";

import { useRouter } from "next/navigation";
import { useFieldArray } from "react-hook-form";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { Meeting, MeetingSchedule } from "@/lib/api/domains/meetings/types";
import { localDateInZone } from "@/lib/format/date";
import { rescheduleMeetingAction, scheduleMeetingAction } from "../actions";
import { meetingSchema, type MeetingValues } from "../schemas";
import { DialogShell, Unmapped, useCampClock, useDialogForm } from "./common";

/** A Calendar day (local midnight) as "YYYY-MM-DD". */
export const pickerDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const hhmm = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** MeetingDialog: schedule (POST) or reschedule (PATCH with If-Match). Never optimistic. */
export function MeetingDialog({
  campId,
  committeeId,
  timeZone,
  schedule,
  meeting,
  onClose,
}: {
  campId: string;
  committeeId: string;
  timeZone: string;
  schedule: MeetingSchedule | null;
  meeting?: Meeting;
  onClose: () => void;
}) {
  const router = useRouter();
  const { today, nowTime } = useCampClock(timeZone);
  const defaults: MeetingValues = meeting
    ? {
        title: meeting.title,
        date: localDateInZone(meeting.startsAt, timeZone),
        startTime: hhmm(meeting.startsAt, timeZone),
        endTime: hhmm(meeting.endsAt, timeZone),
        place: meeting.place ?? "",
        onlineUrl: meeting.onlineUrl ?? "",
        agenda: [],
        note: "",
      }
    : {
        title: schedule?.title ?? "Monthly meeting",
        date: schedule?.nextDate ?? "",
        startTime: schedule?.startTime ?? "",
        endTime: schedule?.endTime ?? "",
        place: schedule?.place ?? "",
        onlineUrl: "",
        agenda: [],
        note: "",
      };
  const { formId, form, alert, fail, c } = useDialogForm(meetingSchema(today, nowTime), defaults);
  const agenda = useFieldArray({ control: form.control, name: "agenda" });
  const submit = form.handleSubmit(async (raw) => {
    const v = raw as MeetingValues;
    const common = { title: v.title.trim(), date: v.date, startTime: v.startTime, endTime: v.endTime, place: v.place.trim() || undefined, onlineUrl: v.onlineUrl.trim() || undefined };
    const res = meeting
      ? await rescheduleMeetingAction(campId, committeeId, meeting.id, { ...common, place: v.place.trim(), onlineUrl: v.onlineUrl.trim() }, meeting.version)
      : await scheduleMeetingAction(campId, committeeId, {
          ...common,
          agenda: v.agenda.map((a) => ({ title: a.title.trim() })),
          note: v.note.trim() || undefined,
        });
    if (res.ok) {
      toast.add({ title: meeting ? "Meeting rescheduled" : "Meeting scheduled", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.status === 412 || res.problem.status === 409) {
      toast.add({ title: "This meeting changed", description: res.problem.detail, type: "error" });
      onClose();
      router.refresh();
      return;
    }
    fail(res.problem);
  });
  return (
    <DialogShell
      title={meeting ? `Reschedule ${meeting.title}` : "Schedule meeting"}
      description="Members are notified."
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={meeting ? "Reschedule" : "Schedule meeting"}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="title" control={c} label="Title" />
        <DateField name="date" control={c} label="Date" disabled={(d) => !!today && pickerDate(d) < today} />
        <div className="grid grid-cols-2 gap-3">
          <TimeField name="startTime" control={c} label="Start time" />
          <TimeField name="endTime" control={c} label="End time" />
        </div>
        <TextField name="place" control={c} label="Place" description="Required unless there's an online link. Book facilities in Facilities." />
        <TextField name="onlineUrl" control={c} label="Online link" type="url" placeholder="https://" />
        {!meeting ? (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Agenda items</legend>
              {agenda.fields.map((f, i) => (
                <div key={f.id} className="flex items-start gap-2">
                  <div className="flex-1">
                    <TextField name={`agenda.${i}.title`} control={c} label={`Item ${i + 1}`} />
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="mt-6 size-11" aria-label={`Remove item ${i + 1}`} onClick={() => agenda.remove(i)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </div>
              ))}
              {agenda.fields.length < 20 ? (
                <Button type="button" variant="outline" className="h-11 self-start" onClick={() => agenda.append({ title: "" })}>
                  <PlusIcon aria-hidden />
                  Add agenda item
                </Button>
              ) : null}
            </fieldset>
            <TextareaField name="note" control={c} label="Note to members" />
          </>
        ) : null}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
