// Navigation model. Built on the server from access + entitlements (Phase 2), passed to the client shell.
// Icons are referenced by name because components can't cross the server/client boundary.

import {
  UserSearchIcon,
  Link2Icon,
  BriefcaseIcon,
  SunIcon,
  UserRoundIcon,
  InboxIcon,
  BellIcon,
  BookOpenIcon,
  ContactIcon,
  HandshakeIcon,
  HousePlusIcon,
  NewspaperIcon,
  BuildingIcon,
  BusFrontIcon,
  CalendarDaysIcon,
  CircleUserIcon,
  ClipboardCheckIcon,
  CompassIcon,
  FileTextIcon,
  GraduationCapIcon,
  HouseIcon,
  MapIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersRoundIcon,
  WalletIcon,
  WrenchIcon,
  SparklesIcon,
  LayoutDashboardIcon,
  UserCogIcon,
  MailPlusIcon,
  PaletteIcon,
  FlagIcon,
  ReceiptIcon,
  DownloadIcon,
  LockIcon,
  KeyRoundIcon,
  NetworkIcon,
  ShoppingCartIcon,
  UtensilsIcon,
  ClockIcon,
  ListChecksIcon,
  BanknoteIcon,
  PiggyBankIcon,
  AwardIcon,
  BarChart3Icon,
  type LucideIcon,
} from "lucide-react";

export const navIcons = {
  home: HouseIcon,
  explore: CompassIcon,
  calendar: CalendarDaysIcon,
  messages: MessageSquareIcon,
  account: CircleUserIcon,
  bus: BusFrontIcon,
  duty: ClipboardCheckIcon,
  committees: UsersRoundIcon,
  finance: WalletIcon,
  facilities: BuildingIcon,
  school: GraduationCapIcon,
  documents: FileTextIcon,
  maintenance: WrenchIcon,
  map: MapIcon,
  notices: MegaphoneIcon,
  notifications: BellIcon,
  admin: ShieldCheckIcon,
  settings: SettingsIcon,
  guide: BookOpenIcon,
  directory: ContactIcon,
  wall: NewspaperIcon,
  groups: HandshakeIcon,
  household: HousePlusIcon,
  // Reserved for the Connect AI entry point (design-system.md § Iconography).
  assistant: SparklesIcon,
  // Camp admin sidebar.
  overview: LayoutDashboardIcon,
  users: UserCogIcon,
  invitations: MailPlusIcon,
  branding: PaletteIcon,
  moderation: FlagIcon,
  billing: ReceiptIcon,
  exports: DownloadIcon,
  security: LockIcon,
  permissions: KeyRoundIcon,
  delegations: NetworkIcon,
  // Standalone HomeConnect (M3).
  groceries: ShoppingCartIcon,
  meals: UtensilsIcon,
  attendance: ClockIcon,
  checklists: ListChecksIcon,
  payroll: BanknoteIcon,
  budgets: PiggyBankIcon,
  rewards: AwardIcon,
  hiring: UserSearchIcon,
  link: Link2Icon,
  work: BriefcaseIcon,
  today: SunIcon,
  profile: UserRoundIcon,
  requests: InboxIcon,
  // BusinessConnect (M4).
  reports: BarChart3Icon,
} satisfies Record<string, LucideIcon>;

export type NavIconName = keyof typeof navIcons;

export type NavItem = { label: string; href: string; icon: NavIconName; badge?: number };

export type NavModel = {
  /** Residents get exactly five: Home, Explore, Calendar, Messages, My Account. */
  primary: NavItem[];
  /** Role tools grouped by role, e.g. "Committee chair", "Finance officer". */
  tools: { group: string; items: NavItem[] }[];
};

export type CampSummary = { slug: string; name: string; logoUrl?: string; initials: string };

export type Membership = CampSummary & { roleLabel: string };

/** The active nav item is the longest href that prefixes the current path. */
export function activeHref(items: NavItem[], pathname: string): string | undefined {
  return items.filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]
    ?.href;
}
