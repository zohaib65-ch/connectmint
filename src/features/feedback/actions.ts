"use server";

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zId, zKey, zVer } from "../common/server";

const idea = z.object({ title: z.string().max(200), description: z.string().max(4000), category: z.string().max(60).optional() });

export async function similarIdeasAction(input: unknown) {
  return runAction(zCamp.extend({ q: z.string().min(3).max(120) }), input, (d, s) => api.similarIdeas(s, d.campId, d.q));
}
export async function createIdeaAction(input: unknown) {
  return runAction(zCamp.extend({ key: zKey, notDuplicateOf: z.array(zId).max(20).optional() }).merge(idea), input, (d, s) =>
    api.createIdea(s, d.campId, { title: d.title, description: d.description, category: d.category, notDuplicateOf: d.notDuplicateOf }, d.key),
  );
}
export async function updateIdeaAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, version: zVer }).merge(idea), input, (d, s) => api.updateIdea(s, d.campId, d.ideaId, { title: d.title, description: d.description, category: d.category }, d.version));
}
export async function withdrawIdeaAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, version: zVer }), input, (d, s) => api.withdrawIdea(s, d.campId, d.ideaId, d.version));
}
export async function voteIdeaAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, value: z.enum(["up", "down"]).nullable(), key: zKey }), input, (d, s) =>
    d.value ? api.voteIdea(s, d.campId, d.ideaId, d.value, d.key) : api.unvoteIdea(s, d.campId, d.ideaId),
  );
}
export async function createCommentAction(input: unknown) {
  return runAction(zCamp.extend({ ideaId: zId, body: z.string().max(2000), parentId: zId.optional(), key: zKey }), input, (d, s) => api.createIdeaComment(s, d.campId, d.ideaId, { body: d.body, parentId: d.parentId }, d.key));
}
export async function updateCommentAction(input: unknown) {
  return runAction(zCamp.extend({ commentId: zId, body: z.string().max(2000), version: zVer }), input, (d, s) => api.updateIdeaComment(s, d.campId, d.commentId, d.body, d.version));
}
export async function deleteCommentAction(input: unknown) {
  return runAction(zCamp.extend({ commentId: zId }), input, (d, s) => api.deleteIdeaComment(s, d.campId, d.commentId));
}
export async function votePollAction(input: unknown) {
  return runAction(zCamp.extend({ pollId: zId, optionIds: z.array(zId).min(1).max(20), key: zKey }), input, (d, s) => api.voteFeedbackPoll(s, d.campId, d.pollId, d.optionIds, d.key));
}
export async function submitSurveyAction(input: unknown) {
  return runAction(zCamp.extend({ surveyId: zId, key: zKey, answers: z.array(z.object({ questionId: zId, value: z.union([z.string().max(1000), z.array(z.string().max(60)).max(20)]) })).max(100) }), input, (d, s) =>
    api.submitSurvey(s, d.campId, d.surveyId, d.answers, d.key),
  );
}
