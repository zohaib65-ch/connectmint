// Consolidated report seed (ADM-24, Enterprise): per-camp figures for the multi-camp operator's camps.
// The real API computes these from each camp's live records; the mock reads them from here.

export type SeedCampFigures = {
  residents: number;
  households: number;
  adults: number;
  children: number;
  eventsUpcoming: number;
  eventsLast90: number;
  /** Fiscal year to date, integer minor units in the camp currency. */
  budgetAllocatedMinor: number;
  budgetCommittedMinor: number;
  budgetActualMinor: number;
  maintenanceOpen: number;
  maintenanceCompleted90: number;
  busSeats: number;
  busRiders: number;
  /** Last six months, oldest first: events held and maintenance requests received. */
  months: { events: number; maintenance: number }[];
};

export const consolidatedFigures: Record<string, SeedCampFigures> = {
  camp_fir: {
    residents: 412,
    households: 138,
    adults: 271,
    children: 141,
    eventsUpcoming: 9,
    eventsLast90: 24,
    budgetAllocatedMinor: 18_500_000,
    budgetCommittedMinor: 3_240_000,
    budgetActualMinor: 9_870_000,
    maintenanceOpen: 17,
    maintenanceCompleted90: 96,
    busSeats: 180,
    busRiders: 151,
    months: [
      { events: 6, maintenance: 31 },
      { events: 8, maintenance: 28 },
      { events: 7, maintenance: 35 },
      { events: 9, maintenance: 30 },
      { events: 7, maintenance: 33 },
      { events: 8, maintenance: 29 },
    ],
  },
  camp_juniper: {
    residents: 268,
    households: 91,
    adults: 182,
    children: 86,
    eventsUpcoming: 5,
    eventsLast90: 13,
    budgetAllocatedMinor: 11_200_000,
    budgetCommittedMinor: 1_150_000,
    budgetActualMinor: 7_430_000,
    maintenanceOpen: 22,
    maintenanceCompleted90: 54,
    busSeats: 96,
    busRiders: 88,
    months: [
      { events: 3, maintenance: 17 },
      { events: 4, maintenance: 21 },
      { events: 5, maintenance: 19 },
      { events: 4, maintenance: 24 },
      { events: 4, maintenance: 18 },
      { events: 5, maintenance: 22 },
    ],
  },
};
