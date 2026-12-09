// School hub demo data (docs/screens.md § SCH-01, SCH-02 mock scenarios). Dates are day offsets from today in the camp
// time zone. Only approved, published content reaches residents; the draft and the withdrawn notice must never show.
// School holidays are the single source for bus-duty holidays too (src/demo-data/bus.ts re-exports them).

export type SchoolAudience = { kind: "all" } | { kind: "guardians" } | { kind: "grade"; grade: string };

export const schoolProfiles: Record<string, { name: string; about: string; contacts: { label: string; name?: string; email?: string }[] } | null> = {
  camp_alder: {
    name: "Greenfield International School",
    about: "Most Stephanie children attend Greenfield. The school office publishes notices here after camp review.",
    contacts: [
      { label: "School office", name: "Front desk", email: "office@greenfield.example" },
      { label: "Transport desk", name: "Martin Clarke", email: "transport@greenfield.example" },
      { label: "Parent liaison", name: "Hana Ito", email: "parents@greenfield.example" },
    ],
  },
  camp_birch: {
    name: "Birch Hollow Primary",
    about: "The local primary school for Birch Hollow families.",
    contacts: [{ label: "School office", email: "office@birchprimary.example" }],
  },
  // School feature on, nothing published yet: the empty state.
  camp_cedar: null,
  camp_elm: null,
};

/** Term dates around today so the hub always shows a current term. */
export const schoolTerms = [
  { campId: "camp_alder", id: "term_2", name: "Term 2", startDay: -40, endDay: 50 },
  { campId: "camp_alder", id: "term_3", name: "Term 3", startDay: 64, endDay: 150 },
  { campId: "camp_birch", id: "bterm_2", name: "Spring term", startDay: -30, endDay: 60 },
];

/** Holidays block bus-duty dates on the same days (busHolidays derives from this list). */
export const schoolHolidays = [
  { campId: "camp_alder", dayOffset: 9, name: "Founders' Day" },
  { campId: "camp_alder", dayOffset: 26, name: "Mid-term break" },
  { campId: "camp_birch", dayOffset: 12, name: "Teacher training day" },
];

export const schoolEvents = [
  { campId: "camp_alder", id: "sev_1", title: "Parent-teacher evening", day: 5, start: "17:00", end: "19:30", location: "Greenfield main hall", description: "Ten-minute meetings with class teachers. Book a slot through the school office." },
  { campId: "camp_alder", id: "sev_2", title: "Sports day", day: 16, start: "08:30", end: "13:00", location: "Greenfield sports field", description: "Families welcome from 10:00. Bring water and a hat." },
  { campId: "camp_alder", id: "sev_3", title: "Book fair", day: -3, start: "14:00", end: "16:00", location: "Library", description: "Second-hand and new books." },
];

export type NoticeSeed = {
  id: string;
  campId: string;
  title: string;
  body: string;
  urgent?: boolean;
  official?: boolean;
  audience: SchoolAudience;
  publishedDay: number;
  publishedHour?: number;
  updatedDay?: number;
  author: { name: string; roleLabel: string };
  attachments?: { id: string; name: string; contentType: string; size: number; file: string; expiredOnce?: boolean }[];
  state: "published" | "draft" | "withdrawn";
};

export const noticeSeeds: NoticeSeed[] = [
  {
    id: "sn_bus_change",
    campId: "camp_alder",
    title: "Early finish on Thursday: buses leave at 12:30",
    body: "<p>School closes early on Thursday for staff training. <strong>All buses leave at 12:30.</strong></p><p>Please make sure someone is at the stop to meet your child. The after-school clubs are cancelled for the day.</p>",
    urgent: true,
    official: true,
    audience: { kind: "all" },
    publishedDay: 0,
    publishedHour: -3,
    author: { name: "School office", roleLabel: "Greenfield International School" },
    attachments: [
      { id: "att_1", name: "Thursday timetable.pdf", contentType: "application/pdf", size: 812, file: "/mock/school/term-calendar.pdf", expiredOnce: true },
      { id: "att_2", name: "Bus stop map.svg", contentType: "image/svg+xml", size: 640, file: "/mock/school/uniform-guide.svg" },
    ],
    state: "published",
  },
  {
    id: "sn_term_dates",
    campId: "camp_alder",
    title: "Term 3 dates confirmed",
    body: "<p>Term 3 starts after the spring break. The full calendar is in the Documents tab.</p><ul><li>Founders' Day: no school</li><li>Mid-term break: one week</li></ul>",
    official: true,
    audience: { kind: "all" },
    publishedDay: -6,
    author: { name: "Hana Ito", roleLabel: "Parent liaison" },
    state: "published",
  },
  {
    id: "sn_uniform",
    campId: "camp_alder",
    title: "Updated: new PE uniform supplier",
    body: "<p>PE kits are now ordered through the school shop. <em>Updated:</em> the old supplier's last order date moved to the end of the month.</p>",
    audience: { kind: "all" },
    publishedDay: -12,
    updatedDay: -2,
    author: { name: "School office", roleLabel: "Greenfield International School" },
    state: "published",
  },
  {
    id: "sn_grade4_trip",
    campId: "camp_alder",
    title: "Grade 4 trip to the science centre",
    body: "<p>Grade 4 visits the science centre next Tuesday. Please sign and return the consent form by Friday.</p>",
    audience: { kind: "grade", grade: "Grade 4" },
    publishedDay: -1,
    author: { name: "Ms Rivera", roleLabel: "Grade 4 teacher" },
    attachments: [{ id: "att_3", name: "Trip consent form.pdf", contentType: "application/pdf", size: 640, file: "/mock/school/trip-consent.pdf" }],
    state: "published",
  },
  {
    id: "sn_parents_survey",
    campId: "camp_alder",
    title: "Parents: wellbeing workshop sign-up",
    body: "<p>An evening workshop for parents on screen time and sleep. Limited to parents and guardians of enrolled children.</p>",
    audience: { kind: "guardians" },
    publishedDay: -4,
    author: { name: "Hana Ito", roleLabel: "Parent liaison" },
    state: "published",
  },
  {
    id: "sn_library",
    campId: "camp_alder",
    title: "Library open on Saturdays",
    body: "<p>The school library opens to families on Saturday mornings from 09:00 to 12:00.</p>",
    audience: { kind: "all" },
    publishedDay: -20,
    author: { name: "School office", roleLabel: "Greenfield International School" },
    state: "published",
  },
  // Must never appear.
  { id: "sn_draft", campId: "camp_alder", title: "Draft: summer camp options", body: "<p>Draft.</p>", audience: { kind: "all" }, publishedDay: 0, author: { name: "School office", roleLabel: "School" }, state: "draft" },
  { id: "sn_withdrawn", campId: "camp_alder", title: "Swimming lessons moved", body: "<p>Withdrawn.</p>", audience: { kind: "all" }, publishedDay: -8, author: { name: "School office", roleLabel: "School" }, state: "withdrawn" },
  { id: "sn_birch_1", campId: "camp_birch", title: "Welcome back", body: "<p>Welcome back to the spring term.</p>", audience: { kind: "all" }, publishedDay: -10, author: { name: "School office", roleLabel: "Birch Hollow Primary" }, state: "published" },
];

/** Five activities across grades (weekday 1 = Monday). */
export const activitySeeds = [
  { campId: "camp_alder", id: "act_robotics", name: "Robotics club", description: "Build and program small robots. All materials provided.", provider: "Greenfield STEM team", grades: ["Grade 4", "Grade 5", "Grade 6"], weekdays: [1, 3], startTime: "15:30", endTime: "16:30", location: "Lab 2", contact: { name: "Mr Okoro", email: "stem@greenfield.example" } },
  { campId: "camp_alder", id: "act_swim", name: "Junior swimming", description: "Small groups by ability. Bring goggles and a towel.", provider: "Aqua Kids", grades: ["Grade 1", "Grade 2", "Grade 3"], weekdays: [2], startTime: "15:15", endTime: "16:00", location: "School pool", contact: { name: "Coach Lina" } },
  { campId: "camp_alder", id: "act_art", name: "Art studio", description: "Painting, clay and printmaking.", provider: "Greenfield arts", grades: ["Grade 3", "Grade 4"], weekdays: [4], startTime: "15:30", endTime: "16:45", location: "Art room" },
  { campId: "camp_alder", id: "act_football", name: "Football", description: "Training and friendly matches.", provider: "Community coaches", grades: ["Grade 5", "Grade 6", "Grade 7", "Grade 8"], weekdays: [2, 4], startTime: "16:00", endTime: "17:00", location: "Sports field", contact: { name: "Coach Ben", email: "sport@greenfield.example" } },
  { campId: "camp_alder", id: "act_chess", name: "Chess club", description: "Beginners welcome.", provider: "Greenfield library", grades: ["Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"], weekdays: [5], startTime: "13:30", endTime: "14:30", location: "Library" },
];

export const schoolDocumentSeeds = [
  { campId: "camp_alder", id: "sdoc_calendar", name: "Term 2 calendar.pdf", contentType: "application/pdf", size: 812, file: "/mock/school/term-calendar.pdf", updatedDay: -14 },
  { campId: "camp_alder", id: "sdoc_uniform", name: "Uniform guide.svg", contentType: "image/svg+xml", size: 640, file: "/mock/school/uniform-guide.svg", updatedDay: -30 },
];
