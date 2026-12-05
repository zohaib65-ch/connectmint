import Link from "next/link";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { PersonCard } from "@/lib/api/domains/directory/types";
import { MessageAction } from "./MessageAction";
import { PersonAvatar } from "./PersonAvatar";

/** One person: avatar, name (links to DIR-04), house, up to two memberships and the Message quick action. */
export function PersonRow({ person, base }: { person: PersonCard; base: string }) {
  return (
    <Item size="sm" className="relative min-h-16 rounded-none border-0 border-b last:border-b-0">
      <ItemMedia>
        <PersonAvatar name={person.name} src={person.avatarUrl} />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <Link
            href={`${base}/directory/people/${person.id}`}
            className="font-medium underline-offset-4 hover:underline after:absolute after:inset-0"
          >
            {person.name}
          </Link>
        </ItemTitle>
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
          {person.houseNumber ? <HouseChip number={person.houseNumber} /> : null}
          {person.youBlocked ? <span className="font-medium text-foreground">You blocked this person</span> : null}
          {person.memberships.map((m, i) => (
            <span key={`${m.type}:${m.id}`} className={i === 1 ? "hidden lg:inline" : undefined}>
              {m.name}
            </span>
          ))}
        </div>
      </ItemContent>
      {person.canMessage ? (
        <ItemActions className="relative z-10">
          <MessageAction
            href={`${base}/messages/new?to=${encodeURIComponent(person.id)}`}
            name={person.name}
            blocked={person.blocked}
            variant="responsive"
          />
        </ItemActions>
      ) : null}
    </Item>
  );
}
