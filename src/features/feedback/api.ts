import "server-only";
import { api } from "@/lib/api";
import type { IdeaQuery } from "@/lib/api/domains/feedback/types";
import { load } from "../common/server";

// Server Component loaders for FBK-01..03.

export type FeedbackTab = "ideas" | "polls" | "surveys";
export const PAGE_SIZE = 12;

export const getFeedback = (campId: string, tab: FeedbackTab, q: Omit<IdeaQuery, "limit">) =>
  load(async (s) => {
    const [settings, ideas, polls, surveys] = await Promise.all([
      api.feedbackSettings(s, campId),
      tab === "ideas" ? api.feedbackIdeas(s, campId, { ...q, limit: PAGE_SIZE }) : null,
      api.feedbackPolls(s, campId, { page: 1, limit: 50 }),
      api.feedbackSurveys(s, campId, { page: 1, limit: 50 }),
    ]);
    return { settings, ideas, polls: tab === "polls" ? polls : null, surveys: tab === "surveys" ? surveys : null, openPolls: polls.items.filter((p) => p.status === "open").length, todoSurveys: surveys.items.filter((x) => x.status === "open" && x.myStatus === "not_started").length };
  });

export const getIdea = (campId: string, ideaId: string) =>
  load(async (s) => {
    const [idea, comments, settings] = await Promise.all([api.feedbackIdea(s, campId, ideaId), api.ideaComments(s, campId, ideaId, { page: 1, limit: 200 }), api.feedbackSettings(s, campId)]);
    return { idea, comments, settings };
  });

export const getSurvey = (campId: string, surveyId: string) => load((s) => api.feedbackSurvey(s, campId, surveyId));
