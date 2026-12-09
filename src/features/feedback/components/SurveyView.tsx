"use client";

import { useEffect, useState } from "react";
import { CheckCircle2Icon, ClipboardXIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { Survey, SurveyQuestion } from "@/lib/api/domains/feedback/types";
import { deleteDraft, draftKey, getDraft, saveDraft } from "@/lib/offline/survey-drafts";
import { newKey } from "../../common/client";
import { submitSurveyAction } from "../actions";

type Ctx = { campId: string; base: string; timeZone: string; viewerId: string };
type Answers = Record<string, string | string[]>;
type Phase = "intro" | "answering" | "review" | "done" | "already" | "closed";

const scaleValues = (q: SurveyQuestion) => (q.scale === "0-10" ? Array.from({ length: 11 }, (_, i) => String(i)) : ["1", "2", "3", "4", "5"]);
const answerText = (q: SurveyQuestion, a: string | string[] | undefined) => {
  if (a === undefined || (Array.isArray(a) ? !a.length : !a.trim())) return "No answer";
  if (q.type === "text" || q.type === "scale") return String(a);
  const ids = Array.isArray(a) ? a : [a];
  return ids.map((id) => q.options?.find((o) => o.id === id)?.label ?? id).join(", ");
};

/** FBK-03: intro, paged Questionnaire, review step and submit. Drafts stay on this device until submit. */
export function SurveyView({ ctx, survey }: { ctx: Ctx; survey: Survey }) {
  const dkey = draftKey(ctx.viewerId, ctx.campId, survey.id);
  const [phase, setPhase] = useState<Phase>(survey.status === "closed" ? "closed" : survey.myStatus === "submitted" ? "already" : "intro");
  const [answers, setAnswers] = useState<Answers>({});
  const [item, setItem] = useState(survey.questions[0]!.id);
  const [draftStarted, setDraftStarted] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<string>("");
  const [key] = useState(newKey);
  const [alert, setAlert] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [discard, setDiscard] = useState(false);

  useEffect(() => {
    getDraft(dkey).then((d) => {
      if (!d) return;
      setDraftStarted(d.startedAt);
      setAnswers(d.answers);
      if (d.item && survey.questions.some((q) => q.id === d.item)) setItem(d.item);
    });
  }, [dkey, survey.questions]);

  useEffect(() => {
    if (phase !== "answering" && phase !== "review") return;
    const now = new Date().toISOString();
    saveDraft({ key: dkey, answers, item, startedAt: startedAt || draftStarted || now, updatedAt: now });
  }, [answers, item, phase, dkey, startedAt, draftStarted]);

  const set = (id: string, v: string | string[]) => setAnswers((a) => ({ ...a, [id]: v }));
  const toggle = (q: SurveyQuestion, id: string, on: boolean) => {
    const cur = (answers[q.id] as string[] | undefined) ?? [];
    set(q.id, on ? [...cur, id] : cur.filter((x) => x !== id));
  };

  const submit = async () => {
    setSending(true);
    setAlert(null);
    try {
      const r = await submitSurveyAction({ campId: ctx.campId, surveyId: survey.id, key, answers: survey.questions.filter((q) => answers[q.id] !== undefined).map((q) => ({ questionId: q.id, value: answers[q.id]! })) });
      if (r.ok) {
        await deleteDraft(dkey);
        toast.add({ title: "Answers submitted", type: "success" });
        setPhase("done");
      } else if (r.problem.code === "already_responded") {
        await deleteDraft(dkey);
        setPhase("already");
      } else if (r.problem.code === "survey_closed") {
        await deleteDraft(dkey);
        setAlert(r.problem.detail ?? "This survey closed, so your answers weren't sent.");
      } else if (r.problem.status === 422) {
        const first = r.problem.errors?.[0];
        if (first) setItem(first.field);
        setPhase("answering");
        setAlert(first?.message ?? "Check your answers.");
      } else setAlert("We couldn't send your answers. They're saved on this device. Try again.");
    } catch {
      setAlert("We couldn't send your answers. They're saved on this device. Try again.");
    } finally {
      setSending(false);
    }
  };

  if (phase === "closed")
    return <EmptyState icon={ClipboardXIcon} title={`This survey closed on ${new Intl.DateTimeFormat("en-GB", { timeZone: ctx.timeZone, day: "numeric", month: "short" }).format(new Date(survey.closesAt))}`} description="Thanks for your interest." action={<ButtonLink href={`${ctx.base}/feedback?tab=surveys`}>Back to feedback</ButtonLink>} />;
  if (phase === "done" || phase === "already")
    return (
      <EmptyState
        icon={CheckCircle2Icon}
        title={phase === "done" ? "Thanks, your answers are in." : "You've already answered this survey."}
        description={survey.anonymous ? "Your answers are anonymous." : "Camp managers can see your answers."}
        action={<ButtonLink href={`${ctx.base}/feedback?tab=surveys`}>Back to feedback</ButtonLink>}
      />
    );

  return (
    <div className="flex max-w-[640px] flex-col gap-5">
      <OfflineBanner message="You're offline. Your answers are saved on this device. Connect to submit them." />
      {alert ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      {phase === "intro" ? (
        <>
          <p>{survey.intro}</p>
          <MetaList
            items={[
              { label: "Closes", value: <DateText value={survey.closesAt} format="date" timeZone={ctx.timeZone} /> },
              { label: "Length", value: `About ${survey.estimatedMinutes} ${survey.estimatedMinutes === 1 ? "minute" : "minutes"}` },
              { label: "Questions", value: String(survey.questions.length) },
            ]}
          />
          <Alert className="bg-info-soft">
            <AlertDescription className="text-foreground">{survey.anonymous ? "Your answers are anonymous. We only record that you responded." : "Your name is attached to your answers. Only camp managers see them."}</AlertDescription>
          </Alert>
          {draftStarted ? (
            <p className="text-sm text-muted-foreground">
              You started this survey on this device on <DateText value={draftStarted} format="date" timeZone={ctx.timeZone} />.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              onClick={() => {
                if (!startedAt) setStartedAt(draftStarted ?? new Date().toISOString());
                setPhase("answering");
              }}
            >
              {draftStarted ? "Continue survey" : "Start survey"}
            </Button>
            {draftStarted ? (
              <Button variant="outline" className="min-h-11" onClick={() => setDiscard(true)}>
                Discard draft
              </Button>
            ) : null}
          </div>
        </>
      ) : null}

      {phase === "answering" ? (
        <Questionnaire
          item={item}
          onItemChange={setItem}
          onSubmit={(e) => {
            e.preventDefault();
            setPhase("review");
          }}
        >
          <QuestionnaireProgress render={(props, state) => <div {...props}>{`Question ${state.current} of ${state.total}`}</div>} />
          {survey.questions.map((q) => {
            const a = answers[q.id];
            const multi = (a as string[] | undefined) ?? [];
            return (
              <QuestionnaireItem key={q.id} name={q.id} required={q.required} multiple={q.type === "multiple"}>
                <QuestionnaireTitle>{q.prompt}</QuestionnaireTitle>
                <QuestionnaireDescription>
                  {[q.required ? "Required" : "Optional", q.maxChoices ? `Choose up to ${q.maxChoices}` : null, q.scaleLabels ? `${scaleValues(q)[0]} = ${q.scaleLabels[0]}, ${scaleValues(q).at(-1)} = ${q.scaleLabels[1]}` : null].filter(Boolean).join(" · ")}
                </QuestionnaireDescription>
                {q.type === "text" ? (
                  <QuestionnaireInput value={(a as string | undefined) ?? ""} onChange={(e) => set(q.id, e.target.value.slice(0, 1000))} placeholder="Type your answer" maxLength={1000} aria-label={q.prompt} />
                ) : (
                  <QuestionnaireChoices className={q.type === "scale" ? (q.scale === "0-10" ? "grid-cols-6 sm:grid-cols-11" : "grid-cols-5") : undefined}>
                    {q.type === "scale"
                      ? scaleValues(q).map((v) => (
                          <QuestionnaireChoice key={v} value={v} checked={a === v} onChange={() => set(q.id, v)} className="justify-center px-2 tabular-nums">
                            {v}
                          </QuestionnaireChoice>
                        ))
                      : q.options!.map((o) =>
                          q.type === "multiple" ? (
                            <QuestionnaireChoice key={o.id} value={o.id} checked={multi.includes(o.id)} disabled={!multi.includes(o.id) && q.maxChoices !== undefined && multi.length >= q.maxChoices} onChange={(e) => toggle(q, o.id, e.target.checked)}>
                              {o.label}
                            </QuestionnaireChoice>
                          ) : (
                            <QuestionnaireChoice key={o.id} value={o.id} checked={a === o.id} onChange={() => set(q.id, o.id)}>
                              {o.label}
                            </QuestionnaireChoice>
                          ),
                        )}
                  </QuestionnaireChoices>
                )}
                <QuestionnaireError>{q.type === "scale" ? "Pick a number on the scale." : q.type === "multiple" ? "Choose at least one answer." : q.type === "text" ? "Write an answer, up to 1000 characters." : "Choose an answer to continue."}</QuestionnaireError>
              </QuestionnaireItem>
            );
          })}
          <QuestionnaireActions className="sticky bottom-20 z-10 rounded-card bg-background py-2 md:static">
            <QuestionnairePrevious>Back</QuestionnairePrevious>
            <QuestionnaireNext>Next</QuestionnaireNext>
            <QuestionnaireSubmit>Review answers</QuestionnaireSubmit>
          </QuestionnaireActions>
        </Questionnaire>
      ) : null}

      {phase === "review" ? (
        <section aria-labelledby="review" className="flex flex-col gap-4">
          <h2 id="review" className="text-base font-semibold text-primary">
            Check your answers
          </h2>
          <ol className="flex flex-col divide-y rounded-card border">
            {survey.questions.map((q, i) => (
              <li key={q.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {i + 1}. {q.prompt}
                  </p>
                  <p className="text-sm text-muted-foreground">{answerText(q, answers[q.id])}</p>
                </div>
                <Button
                  variant="link"
                  className="min-h-11 shrink-0 px-0"
                  onClick={() => {
                    setItem(q.id);
                    setPhase("answering");
                  }}
                >
                  Change<span className="sr-only"> answer to question {i + 1}</span>
                </Button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="min-h-11" onClick={() => setPhase("answering")}>
              Back
            </Button>
            <OnlineOnly reason="You're offline. Connect to submit your answers.">
              <Button className="min-h-11" onClick={submit} disabled={sending} aria-busy={sending}>
                {sending ? <Spinner aria-hidden /> : null}
                Submit answers
              </Button>
            </OnlineOnly>
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        title="Discard your saved answers on this device?"
        description="You'll start the survey again from the first question."
        confirmLabel="Discard draft"
        tone="destructive"
        onConfirm={async () => {
          await deleteDraft(dkey);
          setAnswers({});
          setDraftStarted(null);
          setItem(survey.questions[0]!.id);
          toast.add({ title: "Draft discarded", type: "success" });
        }}
      />
    </div>
  );
}
