// Staff marketplace and hiring (M3 Batch 4; docs/api-contract.md § Staff hiring). The directory shows the worker's
// public listing from authorized providers only. Hiring and verification are a separate record private to the hiring
// household: another household's notes, interview results, checks or offers are never returned. Every step is done by
// a person in the household; the Household Assistant never contacts, interviews or hires.

import type { Money } from "../../types";
import type { EmploymentType, JobRole } from "../home-connect/types";

export type Ref = { id: string; name: string };
export type Provider = { id: string; name: string; kind: "agency" | "independent"; city: string; verifiedOn: string };
export type Availability = "full_time" | "part_time" | "live_in" | "occasional";

/** The worker's public listing. Contact details and references are not part of it. */
export type WorkerListing = {
  id: string;
  name: string;
  headline: string;
  jobRoles: JobRole[];
  availability: Availability;
  city: string;
  yearsExperience: number;
  languages: string[];
  skills: string[];
  about: string;
  rateFrom: Money;
  listedOn: string;
  provider: Provider;
  referenceCount: number;
  qualifications: string[];
  /** This household's own hiring record for the worker, if any. */
  application?: { id: string; stage: HiringStage; status: ApplicationStatus };
};

export type DirectoryQuery = { q?: string; role?: JobRole; availability?: Availability; providerId?: string };
export type Directory = { items: WorkerListing[]; providers: Provider[]; total: number };

/** The steps after Search and View profile. "assignment" = offer accepted, waiting for the household to assign. */
export type HiringStage = "consent" | "interview" | "checks" | "offer" | "assignment";
export type ApplicationStatus = "open" | "hired" | "closed";
export type CloseReason = "candidate_declined" | "not_selected" | "offer_declined" | "withdrawn";

export type HiringCheck = {
  id: string;
  kind: "reference" | "qualification";
  label: string;
  status: "pending" | "verified" | "failed";
  detail?: string;
  checkedOn?: string;
  checkedBy?: string;
};

export type Interview = { date: string; time: string; mode: "in_person" | "video" | "phone"; location?: string; outcome?: "passed" | "not_passed"; notes?: string };
export type Offer = {
  jobRole: JobRole;
  employmentType: EmploymentType;
  startDate: string;
  pay: Money;
  payPer: "hour" | "month";
  propertyIds: string[];
  status: "sent" | "accepted" | "declined";
  sentOn: string;
  answeredOn?: string;
};

export type HiringEvent = { id: string; at: string; actor: string; action: string; detail?: string };

/** The household's private hiring record. */
export type Application = {
  id: string;
  listing: Pick<WorkerListing, "id" | "name" | "headline" | "jobRoles" | "provider" | "rateFrom" | "availability">;
  stage: HiringStage;
  status: ApplicationStatus;
  closeReason?: CloseReason;
  requestedOn: string;
  requestedBy: string;
  message: string;
  consent: { status: "pending" | "granted" | "declined"; on?: string };
  /** Only after the candidate consents. */
  contact?: { email: string; phone: string };
  interview?: Interview;
  checks: HiringCheck[];
  offer?: Offer;
  assignedStaffId?: string;
  notes: { id: string; by: string; body: string; at: string }[];
  history: HiringEvent[];
  version: number;
};
export type ApplicationSummary = Pick<Application, "id" | "listing" | "stage" | "status" | "closeReason" | "requestedOn" | "version"> & { checksDone: number; checksTotal: number };

export type ContactRequestInput = { message: string };
export type InterviewInput = { date: string; time: string; mode: Interview["mode"]; location?: string };
export type InterviewResultInput = { outcome: "passed" | "not_passed"; notes?: string };
export type CheckResultInput = { status: "verified" | "failed"; detail: string };
export type OfferInput = { jobRole: JobRole; employmentType: EmploymentType; startDate: string; payMinor: number; payPer: "hour" | "month"; propertyIds: string[] };
