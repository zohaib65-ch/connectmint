"use server";

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zId, zKey, zVer } from "../common/server";

// FBK-04 actions. The mock (and the backend) validate every rule; zod here only bounds the payload.

const settable = z.enum(["open", "under_review", "planned", "in_progress", "done", "declined"]);
const iso = z.string().max(40);

export async function changeIdeaStatusAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, status: settable, comment: z.string().max(1000), version: zVer }), input, (d, s) => api.changeIdeaStatus(s, d.campId, d.ideaId, { status: d.status, comment: d.comment }, d.version));
}
export async function mergeIdeaAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, targetIdeaId: zId, comment: z.string().max(1000), version: zVer }), input, (d, s) => api.mergeIdea(s, d.campId, d.ideaId, { targetIdeaId: d.targetIdeaId, comment: d.comment }, d.version));
}

const poll = z.object({
  question: z.string().max(200),
  options: z.array(z.string().max(80)).max(10),
  multiple: z.boolean(),
  maxChoices: z.number().int().min(1).max(10).optional(),
  anonymous: z.boolean(),
  allowVoteChange: z.boolean(),
  resultsVisibility: z.enum(["always", "after_vote", "after_close"]),
  audience: z.array(z.string().max(80)).max(30),
  opensAt: iso.optional(),
  closesAt: iso,
});
export async function createPollAction(input: unknown) {
  return runAction(zCamp.extend({ key: zKey, poll }), input, (d, s) => api.createFeedbackPoll(s, d.campId, d.poll, d.key));
}
export async function closePollAction(input: unknown) {
  return runAction(zCamp.extend({ pollId: zId, version: zVer }), input, (d, s) => api.closeFeedbackPoll(s, d.campId, d.pollId, d.version));
}

const question = z.object({
  id: z.string().max(40),
  type: z.enum(["single", "multiple", "scale", "text"]),
  prompt: z.string().max(200),
  required: z.boolean(),
  options: z.array(z.object({ id: z.string().max(40), label: z.string().max(80) })).max(10).optional(),
  maxChoices: z.number().int().min(1).max(10).optional(),
  scale: z.enum(["1-5", "0-10"]).optional(),
  scaleLabels: z.tuple([z.string().max(30), z.string().max(30)]).optional(),
});
const survey = z.object({ title: z.string().max(120), intro: z.string().max(1000), anonymous: z.boolean(), audience: z.string().max(80), opensAt: iso, closesAt: iso, questions: z.array(question).max(30) });

export async function createSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ title: z.string().max(120), key: zKey }), input, (d, s) => api.createSurvey(s, d.campId, d.title, d.key));
}
export async function updateSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId, version: zVer, survey }), input, (d, s) => api.updateSurvey(s, d.campId, d.surveyId, d.survey, d.version));
}
export async function publishSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId, version: zVer, key: zKey }), input, (d, s) => api.publishSurvey(s, d.campId, d.surveyId, d.version, d.key));
}
export async function closeSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId, version: zVer }), input, (d, s) => api.closeSurvey(s, d.campId, d.surveyId, d.version));
}
export async function deleteSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId }), input, (d, s) => api.deleteSurvey(s, d.campId, d.surveyId));
}
export async function surveyResultsAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId }), input, (d, s) => api.surveyResults(s, d.campId, d.surveyId));
}

const status = z.enum(["open", "under_review", "planned", "in_progress", "done", "declined", "merged"]);
export async function saveFeedbackSettingsAction(input: unknown) {
  return runAction(
    zCamp.extend({
      version: zVer,
      settings: z.object({
        voting: z.object({ voteType: z.enum(["up_only", "up_down"]), unit: z.enum(["person", "household"]), maxOpenVotes: z.number().int().nullable(), allowVoteChange: z.boolean(), allowSelfVote: z.boolean(), closeOnStatuses: z.array(status).max(7) }),
        moderation: z.object({ ideas: z.enum(["post_then_review", "review_first"]), comments: z.enum(["post_then_review", "review_first"]) }),
        duplicateDetection: z.enum(["off", "fewer", "more"]),
        categories: z.array(z.string().max(40)).max(20),
      }),
    }),
    input,
    (d, s) => api.saveFeedbackSettings(s, d.campId, d.settings, d.version),
  );
}
