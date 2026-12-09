// Feedback (docs/api-contract.md § Feedback). Audience-filtered; pending review or hidden items are visible to their
// author only (404 for everyone else).

export type IdeaStatus = "open" | "under_review" | "planned" | "in_progress" | "done" | "declined" | "merged";
export type Moderation = "published" | "pending_review" | "hidden";
export type VoteValue = "up" | "down";

export type IdeaSummary = {
  id: string;
  title: string;
  excerpt: string;
  status: IdeaStatus;
  category?: string;
  author: { id: string; name: string };
  createdAt: string;
  editedAt?: string;
  voteCount: number;
  myVote: VoteValue | null;
  commentCount: number;
  moderation: Moderation;
  /** Proposed: the per-row reason the viewer can't vote (own idea, closed status, household already voted, limit). */
  voteBlockedReason?: string;
};

export type Idea = IdeaSummary & {
  description: string;
  updates: { status: IdeaStatus; comment: string; actor: { name: string; roleLabel: string }; at: string }[];
  mergedInto?: { id: string; title: string };
  hiddenReason?: string;
  permissions: { canEdit: boolean; canWithdraw: boolean; canVote: boolean; voteBlockedReason?: string; canComment: boolean };
  version: number;
};

export type IdeaComment = {
  id: string;
  parentId?: string;
  author: { id: string; name: string };
  body: string;
  createdAt: string;
  editedAt?: string;
  deleted: boolean;
  moderation: Moderation;
  permissions: { canEdit: boolean; canDelete: boolean };
  version: number;
};

export type EffectiveSettings = {
  voteType: "up_only" | "up_down";
  unit: "person" | "household";
  maxOpenVotes: number | null;
  votesRemaining: number | null;
  allowVoteChange: boolean;
  allowSelfVote: boolean;
  categories: string[];
  /** Proposed: so the screen can say "Ideas under review need approval before they show." */
  moderation: "post_then_review" | "review_first";
};

export type FeedbackPoll = {
  id: string;
  question: string;
  options: { id: string; label: string; count?: number }[];
  multiple: boolean;
  maxChoices?: number;
  anonymous: boolean;
  allowVoteChange: boolean;
  resultsVisibility: "always" | "after_vote" | "after_close";
  opensAt: string;
  closesAt: string;
  status: "scheduled" | "open" | "closed";
  myVotes: string[];
  totalVotes?: number;
  version: number;
};

export type SurveySummary = { id: string; title: string; closesAt: string; anonymous: boolean; estimatedMinutes: number; questionCount: number; status: "open" | "closed"; myStatus: "not_started" | "submitted" };

export type SurveyQuestion = { id: string; type: "single" | "multiple" | "scale" | "text"; prompt: string; required: boolean; options?: { id: string; label: string }[]; maxChoices?: number; scale?: "1-5" | "0-10"; scaleLabels?: [string, string] };

export type Survey = {
  id: string;
  title: string;
  intro: string;
  anonymous: boolean;
  opensAt: string;
  closesAt: string;
  status: "open" | "closed";
  estimatedMinutes: number;
  questions: SurveyQuestion[];
  questionsLocked: boolean;
  myStatus: "not_started" | "submitted";
  version: number;
};

export type SurveyAnswer = { questionId: string; value: string | string[] };
export type IdeaQuery = { sort: "top" | "new"; status?: IdeaStatus; category?: string; q?: string; mine?: boolean; page: number; limit: number };
export type IdeaInput = { title: string; description: string; category?: string; notDuplicateOf?: string[] };
export type VoteResult = { voteCount: number; myVote: VoteValue | null; votesRemaining: number | null };

// FBK-04 management (needs `feedback.manage`). Survey building (FBK-05, out of scope as a page) folds in here.

export type ManagedIdea = Omit<IdeaSummary, "myVote" | "voteBlockedReason"> & { updatedAt: string; version: number };
export type ManageIdeaQuery = { sort: "votes" | "new"; status?: IdeaStatus; category?: string; from?: string; to?: string; page: number; limit: number };

export type FeedbackManageSettings = {
  voting: { voteType: "up_only" | "up_down"; unit: "person" | "household"; maxOpenVotes: number | null; allowVoteChange: boolean; allowSelfVote: boolean; closeOnStatuses: IdeaStatus[] };
  moderation: { ideas: "post_then_review" | "review_first"; comments: "post_then_review" | "review_first" };
  /** Proposed: duplicate detection sensitivity. */
  duplicateDetection: "off" | "fewer" | "more";
  categories: string[];
  version: number;
};
export type FeedbackSettingsInput = Omit<FeedbackManageSettings, "version">;

export type AudienceOption = { value: string; label: string; memberCount: number };

export type ManagedPoll = Omit<FeedbackPoll, "myVotes"> & { audience: string[]; totalVotes: number };
export type PollInput = {
  question: string;
  options: string[];
  multiple: boolean;
  maxChoices?: number;
  anonymous: boolean;
  allowVoteChange: boolean;
  resultsVisibility: FeedbackPoll["resultsVisibility"];
  audience: string[];
  opensAt?: string;
  closesAt: string;
};

export type ManagedSurveyStatus = "draft" | "scheduled" | "open" | "closed";
export type ManagedSurvey = {
  id: string;
  title: string;
  intro: string;
  anonymous: boolean;
  audience: string;
  opensAt: string;
  closesAt: string;
  status: ManagedSurveyStatus;
  questions: SurveyQuestion[];
  questionsLocked: boolean;
  responseCount: number;
  audienceCount: number;
  version: number;
};
export type SurveyDraftInput = Pick<ManagedSurvey, "title" | "intro" | "anonymous" | "audience" | "opensAt" | "closesAt" | "questions">;
export type SurveyResults = {
  responseCount: number;
  audienceCount: number;
  suppressed: boolean;
  questions: { questionId: string; prompt: string; type: SurveyQuestion["type"]; distribution?: { label: string; count: number }[]; average?: number; textAnswers?: string[] }[];
};
