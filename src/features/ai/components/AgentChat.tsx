"use client";

// AI-02 chat island: history column, the conversation (welcome block on first use), streamed answers with citations,
// proposed actions as Confirmations, and the prompt pinned to the bottom. Online only; a loaded conversation stays
// readable offline.

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLinesIcon, CircleAlertIcon, CircleCheckIcon, CircleSlashIcon } from "lucide-react";
import { AiTurn, Conversation, Loader, Suggestions } from "@/components/shared/ai/elements";
import { PromptInput } from "@/components/shared/ai/PromptInput";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { Agent, AiAction, AiMessage, Conversation as ConversationRow } from "@/lib/api/domains/ai/types";
import { loadEarlierAction } from "../actions";
import { useAgentStream, type LocalMessage } from "../hooks/use-agent-stream";
import { AI_DISCLAIMER, AI_OFFLINE, usageText } from "../labels";
import { ActionConfirmation } from "./ActionConfirmation";
import { GroundedAnswer, InsightChart, NoAuthoritativeAnswer } from "./AnswerParts";
import { ConversationHistory, HistorySheet } from "./ConversationHistory";
import { TranscribeMeetingDialog } from "./TranscribeMeetingDialog";

export type ChatCtx = {
  campId: string;
  campName: string;
  base: string;
  timeZone: string;
  locale: string;
  isAdmin: boolean;
  canTranscribe: boolean;
};

type Props = {
  ctx: ChatCtx;
  agent: Agent;
  history: ConversationRow[];
  messages: AiMessage[];
  nextCursor: string | null;
  conversationId: string | null;
};

export function AgentChat({
  ctx,
  agent,
  history: initialHistory,
  messages: initial,
  nextCursor: initialCursor,
  conversationId: initialId,
}: Props) {
  const router = useRouter();
  const online = useOnline();
  const chatHref = `${ctx.base}/assistant/${agent.slug}`;
  const [history, setHistory] = useState(initialHistory);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [draft, setDraft] = useState("");
  const [transcribing, setTranscribing] = useState(false);

  const onConversation = useCallback(
    (id: string, isNew: boolean) => {
      if (!isNew) return;
      window.history.replaceState(null, "", `${chatHref}?c=${id}`);
      const now = new Date().toISOString();
      setHistory((h) => [{ id, agent: agent.slug, title: "New conversation", createdAt: now, lastMessageAt: now }, ...h]);
    },
    [chatHref, agent.slug],
  );

  const chat = useAgentStream({ campId: ctx.campId, agent: agent.slug, conversationId: initialId, initial, onConversation });
  const { messages, streaming, send, stop, usageProblem, conversationId } = chat;

  const updateAction = (messageId: string, a: AiAction) =>
    chat.setMessages((ms) => ms.map((m) => (m.id === messageId ? { ...m, actions: m.actions.map((x) => (x.id === a.id ? a : x)) } : m)));

  const loadEarlier = async () => {
    if (!cursor || !conversationId) return;
    setLoadingEarlier(true);
    const r = await loadEarlierAction({ campId: ctx.campId, conversationId, cursor });
    setLoadingEarlier(false);
    if (r.ok) {
      chat.setMessages((ms) => [...r.data.items, ...ms]);
      setCursor(r.data.nextCursor);
    }
  };

  const questionBefore = (i: number) => [...messages.slice(0, i)].reverse().find((m) => m.role === "user")?.text;

  const historyProps = {
    items: history,
    activeId: conversationId,
    agentName: agent.name,
    chatHref,
    campId: ctx.campId,
    timeZone: ctx.timeZone,
    online,
  };
  const transcribeButton = agent.supportsTranscription ? (
    ctx.canTranscribe && online ? (
      <Button type="button" variant="outline" onClick={() => setTranscribing(true)}>
        <AudioLinesIcon aria-hidden />
        Transcribe a meeting
      </Button>
    ) : (
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} />}>
          <Button type="button" variant="outline" disabled>
            <AudioLinesIcon aria-hidden />
            Transcribe a meeting
          </Button>
        </TooltipTrigger>
        <TooltipContent>{online ? "Only the chair or meeting organiser can transcribe a meeting." : AI_OFFLINE}</TooltipContent>
      </Tooltip>
    )
  ) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="hidden lg:block" aria-label="Conversations">
        <ConversationHistory {...historyProps} />
      </aside>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="lg:hidden">
          <HistorySheet {...historyProps} />
        </div>
        <OfflineBanner />
        {usageProblem ? (
          <Alert>
            <CircleAlertIcon aria-hidden />
            <AlertTitle>{usageProblem.code === "ai_quota_reached" ? "Allowance used for this month" : "Slow down a little"}</AlertTitle>
            <AlertDescription>
              <p>{usageText(usageProblem)}</p>
              {ctx.isAdmin && usageProblem.code === "ai_quota_reached" ? (
                <ButtonLink href={`${ctx.base}/admin/billing`} variant="outline" size="sm" className="mt-2">
                  View usage
                </ButtonLink>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex h-[calc(100dvh-15rem)] min-h-[26rem] max-w-[760px] flex-col overflow-hidden rounded-card border bg-background lg:h-[calc(100dvh-14rem)]">
          <Conversation
            label={`Conversation with ${agent.name}`}
            scrollKey={`${messages.length}:${messages.at(-1)?.text.length ?? 0}:${messages.at(-1)?.actions.length ?? 0}`}
          >
            {cursor ? (
              <Button
                variant="ghost"
                size="sm"
                className="self-center"
                disabled={loadingEarlier || !online}
                onClick={() => void loadEarlier()}
              >
                Load earlier messages
              </Button>
            ) : null}
            {messages.length === 0 ? (
              <WelcomeBlock agent={agent} online={online} onPick={(t) => void send(t)} />
            ) : (
              messages.map((m, i) => (
                <Turn
                  key={m.id}
                  m={m}
                  ctx={ctx}
                  online={online}
                  onRetrySend={(text, key) => void send(text, key)}
                  onRetryAnswer={() => {
                    const q = questionBefore(i);
                    if (q) void send(q);
                  }}
                  onAction={(a) => updateAction(m.id, a)}
                />
              ))
            )}
          </Conversation>
          <PromptInput
            label={`Ask ${agent.name}`}
            placeholder={agent.slug === "committee-secretary" ? "Paste your meeting notes or ask a question" : "Ask a question"}
            value={draft}
            onValueChange={setDraft}
            onSubmit={(t) => void send(t)}
            onStop={() => void stop()}
            streaming={streaming}
            disabled={!online}
            disabledReason={!online ? AI_OFFLINE : undefined}
            tools={transcribeButton}
            footnote={AI_DISCLAIMER}
          />
        </div>
      </div>
      {agent.supportsTranscription && transcribing ? (
        <TranscribeMeetingDialog
          open={transcribing}
          onOpenChange={setTranscribing}
          campId={ctx.campId}
          timeZone={ctx.timeZone}
          conversationId={conversationId}
          onStarted={(id) => {
            if (id !== conversationId) onConversation(id, true);
          }}
          onReady={() => {
            setTranscribing(false);
            const id = conversationId ?? history[0]?.id;
            router.replace(id ? `${chatHref}?c=${id}` : chatHref);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function WelcomeBlock({ agent, online, onPick }: { agent: Agent; online: boolean; onPick: (t: string) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg">{agent.name}</h2>
        <p className="measure">{agent.description}.</p>
        <p className="measure text-sm text-muted-foreground">{agent.canSee}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold">What it can do</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {agent.canDo.map((x) => (
              <li key={x} className="flex gap-2">
                <CircleCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold">What it won&apos;t do</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {agent.cannotDo.map((x) => (
              <li key={x} className="flex gap-2">
                <CircleSlashIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Anything it offers to do waits for you to confirm, and runs with your own permissions.
      </p>
      <Suggestions items={agent.starterPrompts.slice(0, 4)} onPick={onPick} disabled={!online} />
    </div>
  );
}

function Turn({
  m,
  ctx,
  online,
  onRetrySend,
  onRetryAnswer,
  onAction,
}: {
  m: LocalMessage;
  ctx: ChatCtx;
  online: boolean;
  onRetrySend: (text: string, key: string) => void;
  onRetryAnswer: () => void;
  onAction: (a: AiAction) => void;
}) {
  if (m.role === "user") {
    const footer =
      m.local?.state === "sending" ? (
        "Sending"
      ) : m.local?.state === "failed" ? (
        <span className="flex items-center gap-2 text-destructive">
          {m.local.error ?? "Not sent. Try again."}
          <Button variant="outline" size="sm" disabled={!online} onClick={() => onRetrySend(m.text, m.local!.key)}>
            Retry
          </Button>
        </span>
      ) : undefined;
    return (
      <AiTurn from="user" footer={footer}>
        {m.text}
      </AiTurn>
    );
  }
  const footer =
    m.status === "stopped" ? (
      "Stopped"
    ) : m.status === "failed" ? (
      <span className="flex items-center gap-2 text-destructive">
        The answer was cut off. Try again.
        <Button variant="outline" size="sm" disabled={!online} onClick={onRetryAnswer}>
          Retry
        </Button>
      </span>
    ) : undefined;
  return (
    <div className="flex flex-col gap-3">
      <AiTurn from="assistant" footer={footer}>
        {m.status === "streaming" && !m.text ? (
          <Loader />
        ) : m.grounding === "no_authoritative_answer" ? (
          <NoAuthoritativeAnswer campName={ctx.campName} base={ctx.base} />
        ) : (
          <GroundedAnswer message={m} base={ctx.base} timeZone={ctx.timeZone} />
        )}
        {m.status === "streaming" && m.text ? <Loader label="Still writing" /> : null}
      </AiTurn>
      {m.chart ? (
        <div className="max-w-[760px]">
          <InsightChart chart={m.chart} />
        </div>
      ) : null}
      {m.actions.map((a) => (
        <div key={a.id} className="max-w-[760px]">
          <ActionConfirmation action={a} campId={ctx.campId} base={ctx.base} locale={ctx.locale} online={online} onChange={onAction} />
        </div>
      ))}
    </div>
  );
}
