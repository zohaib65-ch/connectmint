import type { Session } from "../../contract";
import type { AudienceOption, EffectiveSettings, FeedbackManageSettings, FeedbackPoll, FeedbackSettingsInput, ManagedIdea, ManagedPoll, ManagedSurvey, ManageIdeaQuery, PollInput, SurveyDraftInput, SurveyResults, Idea, IdeaComment, IdeaInput, IdeaQuery, IdeaSummary, Survey, SurveyAnswer, SurveySummary, VoteResult, VoteValue } from "./types";

export interface FeedbackApi {
  // GET /camps/{campId}/feedback/ideas
  feedbackIdeas(session: Session, campId: string, q: IdeaQuery): Promise<{ items: IdeaSummary[]; total: number; page: number }>;
  // GET /camps/{campId}/feedback/ideas/similar
  similarIdeas(session: Session, campId: string, q: string): Promise<{ items: { id: string; title: string; status: IdeaSummary["status"]; voteCount: number }[] }>;
  // POST /camps/{campId}/feedback/ideas (Idempotency-Key)
  createIdea(session: Session, campId: string, input: IdeaInput, key: string): Promise<Idea>;
  // GET /camps/{campId}/feedback/ideas/{ideaId}
  feedbackIdea(session: Session, campId: string, ideaId: string): Promise<Idea>;
  // PATCH /camps/{campId}/feedback/ideas/{ideaId} (If-Match)
  updateIdea(session: Session, campId: string, ideaId: string, input: Omit<IdeaInput, "notDuplicateOf">, version: number): Promise<Idea>;
  // POST /camps/{campId}/feedback/ideas/{ideaId}/withdraw (If-Match)
  withdrawIdea(session: Session, campId: string, ideaId: string, version: number): Promise<void>;
  // PUT /camps/{campId}/feedback/ideas/{ideaId}/vote (Idempotency-Key)
  voteIdea(session: Session, campId: string, ideaId: string, value: VoteValue, key: string): Promise<VoteResult>;
  // DELETE /camps/{campId}/feedback/ideas/{ideaId}/vote
  unvoteIdea(session: Session, campId: string, ideaId: string): Promise<VoteResult>;
  // GET /camps/{campId}/feedback/ideas/{ideaId}/comments
  ideaComments(session: Session, campId: string, ideaId: string, q: { page: number; limit: number }): Promise<{ items: IdeaComment[]; total: number }>;
  // POST /camps/{campId}/feedback/ideas/{ideaId}/comments (Idempotency-Key)
  createIdeaComment(session: Session, campId: string, ideaId: string, input: { body: string; parentId?: string }, key: string): Promise<IdeaComment>;
  // PATCH /camps/{campId}/feedback/comments/{commentId} (If-Match)
  updateIdeaComment(session: Session, campId: string, commentId: string, body: string, version: number): Promise<IdeaComment>;
  // DELETE /camps/{campId}/feedback/comments/{commentId}
  deleteIdeaComment(session: Session, campId: string, commentId: string): Promise<void>;
  // GET /camps/{campId}/feedback/settings/effective
  feedbackSettings(session: Session, campId: string): Promise<EffectiveSettings>;
  // GET /camps/{campId}/feedback/polls
  feedbackPolls(session: Session, campId: string, q: { page: number; limit: number }): Promise<{ items: FeedbackPoll[]; total: number }>;
  // PUT /camps/{campId}/feedback/polls/{pollId}/vote (Idempotency-Key)
  voteFeedbackPoll(session: Session, campId: string, pollId: string, optionIds: string[], key: string): Promise<FeedbackPoll>;
  // GET /camps/{campId}/feedback/surveys
  feedbackSurveys(session: Session, campId: string, q: { page: number; limit: number }): Promise<{ items: SurveySummary[]; total: number }>;
  // GET /camps/{campId}/feedback/surveys/{surveyId}
  feedbackSurvey(session: Session, campId: string, surveyId: string): Promise<Survey>;
  // POST /camps/{campId}/feedback/surveys/{surveyId}/responses (Idempotency-Key)
  submitSurvey(session: Session, campId: string, surveyId: string, answers: SurveyAnswer[], key: string): Promise<{ submittedAt: string }>;

  // FBK-04 (feedback.manage)
  // GET /camps/{campId}/feedback/ideas?view=manage
  manageIdeas(session: Session, campId: string, q: ManageIdeaQuery): Promise<{ items: ManagedIdea[]; total: number }>;
  // POST /camps/{campId}/feedback/ideas/{ideaId}/status (If-Match)
  changeIdeaStatus(session: Session, campId: string, ideaId: string, input: { status: Idea["status"]; comment: string }, version: number): Promise<Idea>;
  // POST /camps/{campId}/feedback/ideas/{ideaId}/merge (If-Match)
  mergeIdea(session: Session, campId: string, ideaId: string, input: { targetIdeaId: string; comment: string }, version: number): Promise<{ target: Idea }>;
  // GET /camps/{campId}/feedback/polls?view=manage
  managePolls(session: Session, campId: string): Promise<{ items: ManagedPoll[]; total: number }>;
  // POST /camps/{campId}/feedback/polls (Idempotency-Key)
  createFeedbackPoll(session: Session, campId: string, input: PollInput, key: string): Promise<ManagedPoll>;
  // POST /camps/{campId}/feedback/polls/{pollId}/close (If-Match)
  closeFeedbackPoll(session: Session, campId: string, pollId: string, version: number): Promise<ManagedPoll>;
  // GET /camps/{campId}/feedback/surveys?view=manage
  manageSurveys(session: Session, campId: string): Promise<{ items: ManagedSurvey[]; total: number }>;
  // POST /camps/{campId}/feedback/surveys (Idempotency-Key)
  createSurvey(session: Session, campId: string, title: string, key: string): Promise<ManagedSurvey>;
  // PATCH /camps/{campId}/feedback/surveys/{surveyId} (If-Match)
  updateSurvey(session: Session, campId: string, surveyId: string, input: SurveyDraftInput, version: number): Promise<ManagedSurvey>;
  // POST /camps/{campId}/feedback/surveys/{surveyId}/publish (If-Match, Idempotency-Key)
  publishSurvey(session: Session, campId: string, surveyId: string, version: number, key: string): Promise<ManagedSurvey>;
  // POST /camps/{campId}/feedback/surveys/{surveyId}/close (If-Match)
  closeSurvey(session: Session, campId: string, surveyId: string, version: number): Promise<ManagedSurvey>;
  // DELETE /camps/{campId}/feedback/surveys/{surveyId}
  deleteSurvey(session: Session, campId: string, surveyId: string): Promise<void>;
  // GET /camps/{campId}/feedback/surveys/{surveyId}/results
  surveyResults(session: Session, campId: string, surveyId: string): Promise<SurveyResults>;
  // GET /camps/{campId}/feedback/settings
  manageFeedbackSettings(session: Session, campId: string): Promise<FeedbackManageSettings>;
  // PUT /camps/{campId}/feedback/settings (If-Match)
  saveFeedbackSettings(session: Session, campId: string, input: FeedbackSettingsInput, version: number): Promise<FeedbackManageSettings>;
  // GET /camps/{campId}/audiences/options
  audienceOptions(session: Session, campId: string): Promise<{ items: AudienceOption[] }>;
}
