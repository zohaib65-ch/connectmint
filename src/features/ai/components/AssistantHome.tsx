// AI-01 Assistant home: the agents this person may use, grouped by role when they have several, and their recent
// conversations. Admins see an allowance notice when less than 10% is left.

import Link from "next/link";
import { ChevronRightIcon, GaugeIcon, MessagesSquareIcon, SparklesIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { Agent, AiUsage, Conversation } from "@/lib/api/domains/ai/types";
import { agentIcons, roleGroupLabels, roleGroupOrder } from "../labels";

type Props = { base: string; timeZone: string; agents: Agent[]; recent: Conversation[]; usage: AiUsage | null };

export function AssistantHome({ base, timeZone, agents, recent, usage }: Props) {
  const groups = roleGroupOrder.map((g) => ({ g, items: agents.filter((a) => a.roleGroup === g) })).filter((x) => x.items.length);
  const grouped = groups.length > 1;
  const names = Object.fromEntries(agents.map((a) => [a.slug, a.name]));
  const low = usage && usage.remainingThisMonth < usage.allowance * 0.1;

  return (
    <div className="flex flex-col gap-6">
      <OfflineBanner />
      {low ? (
        <Alert className="bg-info-soft">
          <GaugeIcon aria-hidden />
          <AlertTitle>Your camp has used most of this month&apos;s Connect AI allowance.</AlertTitle>
          <AlertDescription>
            <p className="tabular">
              {usage.used} of {usage.allowance} questions used. It resets on{" "}
              <DateText value={usage.resetsOn} format="date" timeZone={timeZone} />.
            </p>
            <ButtonLink href={`${base}/admin/billing`} variant="outline" size="sm" className="mt-2">
              View usage
            </ButtonLink>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="ai-agents" className="flex flex-col gap-4">
          <h2 id="ai-agents">Agents</h2>
          {!agents.length ? (
            <EmptyState
              icon={SparklesIcon}
              title="Connect AI agents show here"
              description="None are available to your role in this camp. Ask your camp admin."
            />
          ) : (
            groups.map(({ g, items }) => (
              <div key={g} className="flex flex-col gap-2">
                {grouped ? <h3 className="text-base">{roleGroupLabels[g]}</h3> : null}
                <ItemGroup className="rounded-card border bg-card">
                  {items.map((a) => {
                    const Icon = agentIcons[a.icon];
                    return (
                      <Item key={a.slug} render={<Link href={`${base}/assistant/${a.slug}`} />}>
                        <ItemMedia variant="icon" className="size-10 rounded-tile bg-accent text-primary">
                          <Icon aria-hidden className="size-5" />
                        </ItemMedia>
                        <ItemContent>
                          <ItemTitle>{a.name}</ItemTitle>
                          <ItemDescription>{a.description}</ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          <span className="hidden text-sm font-medium text-primary md:inline">Open</span>
                          <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                        </ItemActions>
                      </Item>
                    );
                  })}
                </ItemGroup>
              </div>
            ))
          )}
        </section>
        <section aria-labelledby="ai-recent" className="flex flex-col gap-4">
          <h2 id="ai-recent">Recent conversations</h2>
          {!recent.length ? (
            <EmptyState
              icon={MessagesSquareIcon}
              title="Your conversations show here"
              description="You haven't asked Connect AI anything yet. Open the Camp Guide Assistant to start."
              action={
                <ButtonLink href={`${base}/assistant/camp-guide`} variant="outline">
                  Open Camp Guide Assistant
                </ButtonLink>
              }
            />
          ) : (
            <ItemGroup className="rounded-card border bg-card">
              {recent.map((c) => (
                <Item key={c.id} size="sm" render={<Link href={`${base}/assistant/${c.agent}?c=${c.id}`} />}>
                  <ItemContent>
                    <ItemTitle className="line-clamp-1">{c.title}</ItemTitle>
                    <ItemDescription className="flex flex-wrap gap-x-3">
                      <span>{names[c.agent] ?? "Connect AI"}</span>
                      <DateText value={c.lastMessageAt} format="relative" timeZone={timeZone} />
                    </ItemDescription>
                  </ItemContent>
                  <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                </Item>
              ))}
            </ItemGroup>
          )}
        </section>
      </div>
    </div>
  );
}
