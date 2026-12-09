import { CalendarDaysIcon, MessagesSquareIcon, ShieldCheckIcon, UsersRoundIcon } from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";

const highlights = [
  { icon: UsersRoundIcon, text: "Your neighbours, groups and committees in one place" },
  { icon: CalendarDaysIcon, text: "Events, bus duty and bookings without the group chats" },
  { icon: MessagesSquareIcon, text: "Notices and messages that reach the right people" },
  { icon: ShieldCheckIcon, text: "Private by default. Your camp, your rules" },
];

/** Left brand panel shared by every auth screen (large screens only). */
export function AuthBrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-linear-to-br from-primary to-primary/80 p-10 text-primary-foreground lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col xl:p-14">
      <span aria-hidden className="absolute -top-24 -right-24 size-80 rounded-full bg-primary-foreground/10" />
      <span aria-hidden className="absolute -bottom-32 -left-20 size-96 rounded-full bg-highlight/20" />
      <div className="relative w-fit rounded-control bg-card px-3 py-2">
        <BrandLogo />
      </div>
      <div className="relative mt-auto max-w-md space-y-6 pb-6">
        <h2 className="text-4xl leading-tight font-semibold text-primary-foreground">Community life, all in one place.</h2>
        <ul className="space-y-3">
          {highlights.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-primary-foreground/90">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15">
                <Icon className="size-5" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
