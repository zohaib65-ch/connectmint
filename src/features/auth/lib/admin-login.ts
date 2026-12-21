/** Fixed demo credentials per admin portal (mock passwords). */
export const ADMIN_LOGINS = {
  /** /platform/login: CollabMint platform admin (Morgan Ellis) → /platform */
  platform: { email: "morgan.ellis@collabmint.example", password: "collabmint-demo", to: "/platform", label: "Platform admin" },
} as const;
export type AdminPortal = keyof typeof ADMIN_LOGINS;

/** /login demo accounts, one per role (camp Stephanie; all use the mock password). */
export const DEMO_PASSWORD_HINT = "collabmint-demo";
export const RESIDENT_LOGINS = [
  { role: "Resident", email: "noor.haddad@alder.example" },
  { role: "Camp admin", email: "stephanie@admin.com", password: "stephanie-admin" },
  { role: "Guardian", email: "marta.kowalski@alder.example" },
  { role: "Committee member", email: "olu.adeyemi@alder.example" },
  { role: "Committee chair", email: "daniel.okafor@alder.example" },
  { role: "Finance officer", email: "hiba.rahman@alder.example" },
  { role: "Coordinator", email: "samir.tanaka@alder.example" },
  { role: "Bus volunteer", email: "karim.haddad@alder.example" },
  { role: "Bus personnel", email: "joseph.mutua@alder.example" },
  { role: "Household staff", email: "rosa.delacruz@alder.example" },
  { role: "Maintenance crew", email: "ravi.menon@alder.example" },
  // Standalone HomeConnect (M3): households with no camp → /homeconnect
  { role: "HomeConnect owner", email: "adjoa.asante@home.example" },
  { role: "HomeConnect manager", email: "kofi.asante@home.example" },
  { role: "HomeConnect teen", email: "yaw.asante@home.example" },
  { role: "HomeConnect 2nd household", email: "petra.varga@home.example" },
  // M3 Batch 4: standalone household staff logins → /homeconnect/work
  { role: "Household staff (standalone)", email: "lucia.m@staff.example" },
  { role: "Staff for two households", email: "zsofia.kiss@staff.example" },
  // M4 BusinessConnect: standalone businesses → /business
  { role: "Business owner", email: "hassan@harborpine.example" },
  { role: "Business admin", email: "claire@harborpine.example" },
  { role: "Business manager", email: "marcus@harborpine.example" },
  { role: "Business employee", email: "sofia@harborpine.example" },
  { role: "Business contractor", email: "tomas.silva@contractor.example" },
  { role: "Business finance officer", email: "priyanka@harborpine.example" },
  { role: "Business customer portal", email: "olivia@grantdental.example" },
  { role: "Camp + household + business", email: "ama.osei@birch.example" },
  { role: "Business owner (2nd business)", email: "jonas@lumendental.example" },
] as const;
