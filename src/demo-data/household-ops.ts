// Demo data for M3 Batch 3 (full HomeConnect household operations): salary records and two pay periods, reward rules
// and a pending bonus, recurring maintenance (one overdue), three vendors, a month of household spending and the
// category budgets. Dates are day offsets from "today" in the household's time zone so the demo never goes stale.

export type SeedSalary = {
  staffId: string;
  basis: "salary" | "hourly";
  rateMinor: number;
  period: "weekly" | "biweekly" | "monthly";
  overtimeMultiplier: number;
  standardHoursPerWeek: number;
  /** Days from today. */
  effectiveD: number;
};

export const seedSalaries: SeedSalary[] = [
  { staffId: "hstf_lucia", basis: "salary", rateMinor: 420000, period: "monthly", overtimeMultiplier: 1.5, standardHoursPerWeek: 40, effectiveD: -380 },
  { staffId: "hstf_samuel", basis: "hourly", rateMinor: 3800, period: "monthly", overtimeMultiplier: 1.5, standardHoursPerWeek: 20, effectiveD: -150 },
  { staffId: "hstf_david", basis: "salary", rateMinor: 380000, period: "monthly", overtimeMultiplier: 1.5, standardHoursPerWeek: 40, effectiveD: -600 },
  { staffId: "hstf_rob", basis: "hourly", rateMinor: 3200, period: "biweekly", overtimeMultiplier: 1.25, standardHoursPerWeek: 4, effectiveD: -90 },
];

/** Last month's pay, already paid. Figures are frozen once a period is approved, so they're stored, not worked out. */
export const seedPaidPeriod = {
  id: "pp_asante_prev",
  householdId: "hhs_asante",
  /** Calendar month offset from this month. */
  monthsAgo: 1,
  approvedById: "u_adjoa",
  lines: [
    { staffId: "hstf_lucia", hoursWorked: 172, overtimeHours: 3, baseMinor: 420000, overtimeMinor: 10898, bonuses: [], deductions: [{ label: "Health insurance share", minor: 12000 }], advances: [], payment: { paidD: 2, method: "bank_transfer" as const, reference: "TRF-88412", receipt: "Transfer confirmation.pdf" } },
    { staffId: "hstf_samuel", hoursWorked: 84, overtimeHours: 6, baseMinor: 319200, overtimeMinor: 34200, bonuses: [{ label: "Birthday dinner for 20", minor: 15000 }], deductions: [], advances: [], payment: { paidD: 2, method: "bank_transfer" as const, reference: "TRF-88413" } },
    { staffId: "hstf_david", hoursWorked: 168, overtimeHours: 0, baseMinor: 380000, overtimeMinor: 0, bonuses: [], deductions: [], advances: [{ label: "Advance repaid", minor: 20000 }], payment: { paidD: 2, method: "bank_transfer" as const, reference: "TRF-88414" } },
    { staffId: "hstf_rob", hoursWorked: 17, overtimeHours: 0, baseMinor: 54400, overtimeMinor: 0, bonuses: [], deductions: [], advances: [], payment: { paidD: 3, method: "cash" as const, receipt: "Signed cash receipt.jpg" } },
  ],
};

/** This month's pay: a draft worked out from timesheets and salaries until someone approves it. */
export const seedDraftPeriod = {
  id: "pp_asante_now",
  householdId: "hhs_asante",
  adjustments: [
    { id: "adj_1", staffId: "hstf_samuel", kind: "advance" as const, label: "Advance for car repair", minor: 30000 },
    { id: "adj_2", staffId: "hstf_lucia", kind: "deduction" as const, label: "Health insurance share", minor: 12000 },
  ],
};

export const seedRewardRules: { id: string; householdId: string; name: string; kind: "perfect_attendance" | "tasks_completed" | "custom"; threshold?: number; periodDays: number; points: number; bonusMinor?: number; active: boolean }[] = [
  { id: "rr_attendance", householdId: "hhs_asante", name: "Perfect attendance", kind: "perfect_attendance", periodDays: 14, points: 50, bonusMinor: 5000, active: true },
  { id: "rr_tasks", householdId: "hhs_asante", name: "Tasks champion", kind: "tasks_completed", threshold: 8, periodDays: 14, points: 30, active: true },
  { id: "rr_above", householdId: "hhs_asante", name: "Above and beyond", kind: "custom", periodDays: 30, points: 25, active: true },
];

export const seedAwards: { id: string; householdId: string; staffId: string; ruleId?: string; points: number; note?: string; d: number; byId: string }[] = [
  { id: "aw_1", householdId: "hhs_asante", staffId: "hstf_samuel", ruleId: "rr_above", points: 25, note: "Cooked for 20 at short notice for Efua’s birthday.", d: -34, byId: "u_adjoa" },
  { id: "aw_2", householdId: "hhs_asante", staffId: "hstf_rob", ruleId: "rr_attendance", points: 50, d: -30, byId: "u_kofi" },
  { id: "aw_3", householdId: "hhs_asante", staffId: "hstf_lucia", ruleId: "rr_tasks", points: 30, d: -16, byId: "u_kofi" },
  { id: "aw_4", householdId: "hhs_asante", staffId: "hstf_samuel", ruleId: "rr_above", points: 25, note: "Stayed late to clean up after the storm.", d: -3, byId: "u_kofi" },
];

export const seedBonuses: { id: string; householdId: string; staffId: string; amountMinor: number; reason: string; ruleId?: string; status: "pending" | "approved" | "declined"; requestedById: string; d: number }[] = [
  { id: "bn_samuel", householdId: "hhs_asante", staffId: "hstf_samuel", amountMinor: 10000, reason: "Stayed late to clean up after the storm.", ruleId: "rr_above", status: "pending", requestedById: "u_kofi", d: -3 },
];

export const seedVendors: { id: string; householdId: string; name: string; serviceType: "hvac" | "plumbing" | "electrical" | "cleaning" | "garden" | "pool" | "pest" | "appliance" | "general" | "other"; contactName?: string; phone?: string; email?: string; notes?: string }[] = [
  { id: "vn_coolair", householdId: "hhs_asante", name: "CoolAir Services", serviceType: "hvac", contactName: "Marco Ruiz", phone: "+1 650 555 0190", email: "service@coolair.example", notes: "Ask for Marco. Gate code is shared on the day." },
  { id: "vn_bluewave", householdId: "hhs_asante", name: "BlueWave Pools", serviceType: "pool", contactName: "Jen Ito", phone: "+1 530 555 0122", notes: "Lake house only. Invoices by email at the end of the month." },
  { id: "vn_bayplumb", householdId: "hhs_asante", name: "Bay Plumbing Co.", serviceType: "plumbing", phone: "+1 650 555 0108", email: "jobs@bayplumbing.example" },
];

export const seedSchedules: { id: string; householdId: string; propertyId: string; title: string; every: number; unit: "week" | "month" | "year"; nextD: number; remindDaysBefore: number; assignee?: { kind: "vendor" | "staff"; id: string }; estimatedMinor?: number; notes?: string }[] = [
  { id: "ms_ac", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "AC service", every: 3, unit: "month", nextD: -5, remindDaysBefore: 7, assignee: { kind: "vendor", id: "vn_coolair" }, estimatedMinor: 18000, notes: "Filters and coolant check on both units." },
  { id: "ms_pool", householdId: "hhs_asante", propertyId: "prop_asante_lake", title: "Pool clean and chemicals", every: 1, unit: "month", nextD: 4, remindDaysBefore: 5, assignee: { kind: "vendor", id: "vn_bluewave" }, estimatedMinor: 15000 },
  { id: "ms_gutters", householdId: "hhs_asante", propertyId: "prop_asante_lake", title: "Clear the gutters", every: 6, unit: "month", nextD: 41, remindDaysBefore: 14, assignee: { kind: "staff", id: "hstf_rob" } },
  { id: "ms_alarms", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Test smoke and CO alarms", every: 1, unit: "year", nextD: 120, remindDaysBefore: 14, assignee: { kind: "staff", id: "hstf_lucia" } },
];

export const seedJobs: { id: string; householdId: string; propertyId: string; scheduleId?: string; title: string; d: number; assignee?: { kind: "vendor" | "staff"; id: string }; costMinor?: number; notes?: string }[] = [
  { id: "mj_1", householdId: "hhs_asante", propertyId: "prop_asante_main", scheduleId: "ms_ac", title: "AC service", d: -97, assignee: { kind: "vendor", id: "vn_coolair" }, costMinor: 17500 },
  { id: "mj_2", householdId: "hhs_asante", propertyId: "prop_asante_lake", scheduleId: "ms_pool", title: "Pool clean and chemicals", d: -26, assignee: { kind: "vendor", id: "vn_bluewave" }, costMinor: 15000 },
  { id: "mj_3", householdId: "hhs_asante", propertyId: "prop_asante_main", title: "Fix the leaking kitchen tap", d: -12, assignee: { kind: "vendor", id: "vn_bayplumb" }, costMinor: 22000, notes: "Replaced the cartridge." },
  { id: "mj_4", householdId: "hhs_asante", propertyId: "prop_asante_lake", scheduleId: "ms_gutters", title: "Clear the gutters", d: -142, assignee: { kind: "staff", id: "hstf_rob" } },
];

/** A month of bills and other household spending (utilities and other). Groceries, staff pay and maintenance come from their own records. */
export const seedExpenses: { id: string; householdId: string; d: number; category: "utilities" | "other" | "maintenance" | "groceries" | "staff"; propertyId?: string; description: string; minor: number }[] = [
  { id: "ex_1", householdId: "hhs_asante", d: -28, category: "utilities", propertyId: "prop_asante_main", description: "Electricity", minor: 31200 },
  { id: "ex_2", householdId: "hhs_asante", d: -27, category: "utilities", propertyId: "prop_asante_lake", description: "Electricity", minor: 9800 },
  { id: "ex_3", householdId: "hhs_asante", d: -21, category: "utilities", propertyId: "prop_asante_main", description: "Water and sewer", minor: 14600 },
  { id: "ex_4", householdId: "hhs_asante", d: -20, category: "utilities", propertyId: "prop_asante_main", description: "Internet and phone", minor: 11900 },
  { id: "ex_5", householdId: "hhs_asante", d: -18, category: "other", propertyId: "prop_asante_main", description: "Home insurance (monthly)", minor: 24500 },
  { id: "ex_6", householdId: "hhs_asante", d: -14, category: "utilities", propertyId: "prop_asante_lake", description: "Propane delivery", minor: 18700 },
  { id: "ex_7", householdId: "hhs_asante", d: -9, category: "other", description: "Staff uniforms", minor: 16000 },
  { id: "ex_8", householdId: "hhs_asante", d: -6, category: "utilities", propertyId: "prop_asante_lake", description: "Water", minor: 4300 },
  { id: "ex_9", householdId: "hhs_asante", d: -2, category: "other", propertyId: "prop_asante_lake", description: "Boat dock permit", minor: 12000 },
  { id: "ex_10", householdId: "hhs_asante", d: -45, category: "utilities", propertyId: "prop_asante_main", description: "Electricity", minor: 29400 },
  { id: "ex_11", householdId: "hhs_asante", d: -50, category: "other", propertyId: "prop_asante_main", description: "Home insurance (monthly)", minor: 24500 },
  { id: "ex_12", householdId: "hhs_varga", d: -3, category: "utilities", propertyId: "prop_varga_flat", description: "Electricity", minor: 6400 },
];

export const seedCategoryBudgets: { householdId: string; category: "groceries" | "staff" | "maintenance" | "utilities" | "other"; monthlyMinor: number }[] = [
  { householdId: "hhs_asante", category: "groceries", monthlyMinor: 120000 },
  { householdId: "hhs_asante", category: "staff", monthlyMinor: 1300000 },
  { householdId: "hhs_asante", category: "maintenance", monthlyMinor: 60000 },
  { householdId: "hhs_asante", category: "utilities", monthlyMinor: 90000 },
  { householdId: "hhs_asante", category: "other", monthlyMinor: 50000 },
  { householdId: "hhs_varga", category: "utilities", monthlyMinor: 15000 },
];

/** Reminders the Household Assistant set earlier (people confirmed each one). */
export const seedAssistantReminders: { id: string; householdId: string; title: string; d: number; byId: string }[] = [
  { id: "ar_1", householdId: "hhs_asante", title: "Book the lake house chimney sweep before winter", d: 9, byId: "u_adjoa" },
];
