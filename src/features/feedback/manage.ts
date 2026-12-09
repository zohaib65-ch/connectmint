import "server-only";
import { api } from "@/lib/api";
import type { ManageIdeaQuery } from "@/lib/api/domains/feedback/types";
import { load } from "../common/server";

// Server Component loader for FBK-04 Manage feedback (FBK-05 survey building folds into the Surveys tab).

export type ManageTab = "ideas" | "polls" | "surveys" | "settings";
export const MANAGE_PAGE_SIZE = 15;

export const getFeedbackManage = (campId: string, tab: ManageTab, q: Omit<ManageIdeaQuery, "limit">) =>
  load(async (s) => {
    const [settings, ideas, targets, polls, surveys, audiences] = await Promise.all([
      api.manageFeedbackSettings(s, campId),
      tab === "ideas" ? api.manageIdeas(s, campId, { ...q, limit: MANAGE_PAGE_SIZE }) : null,
      tab === "ideas" ? Promise.all([api.manageIdeas(s, campId, { sort: "votes", status: "open", page: 1, limit: 100 }), api.manageIdeas(s, campId, { sort: "votes", status: "under_review", page: 1, limit: 100 })]) : null,
      tab === "polls" ? api.managePolls(s, campId) : null,
      tab === "surveys" ? api.manageSurveys(s, campId) : null,
      tab === "polls" || tab === "surveys" ? api.audienceOptions(s, campId) : null,
    ]);
    return { settings, ideas, mergeTargets: targets ? [...targets[0].items, ...targets[1].items].map((i) => ({ id: i.id, title: i.title })) : [], polls, surveys, audiences: audiences?.items ?? [] };
  });
