import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { FeedbackApi } from "./contract";

const f0 = (campId: string) => `/camps/${campId}/feedback`;

export const feedbackHttp: FeedbackApi = {
  feedbackIdeas: (s, campId, q) => get(s, `${f0(campId)}/ideas${qs(q)}`),
  similarIdeas: (s, campId, q) => get(s, `${f0(campId)}/ideas/similar${qs({ q })}`),
  createIdea: (s, campId, input, key) => send(s, "POST", `${f0(campId)}/ideas`, input, { key }),
  feedbackIdea: (s, campId, id) => get(s, `${f0(campId)}/ideas/${enc(id)}`),
  updateIdea: (s, campId, id, input, version) => send(s, "PATCH", `${f0(campId)}/ideas/${enc(id)}`, input, { version }),
  withdrawIdea: (s, campId, id, version) => send(s, "POST", `${f0(campId)}/ideas/${enc(id)}/withdraw`, undefined, { version }),
  voteIdea: (s, campId, id, value, key) => send(s, "PUT", `${f0(campId)}/ideas/${enc(id)}/vote`, { value }, { key }),
  unvoteIdea: (s, campId, id) => send(s, "DELETE", `${f0(campId)}/ideas/${enc(id)}/vote`),
  ideaComments: (s, campId, id, q) => get(s, `${f0(campId)}/ideas/${enc(id)}/comments${qs(q)}`),
  createIdeaComment: (s, campId, id, input, key) => send(s, "POST", `${f0(campId)}/ideas/${enc(id)}/comments`, input, { key }),
  updateIdeaComment: (s, campId, id, body, version) => send(s, "PATCH", `${f0(campId)}/comments/${enc(id)}`, { body }, { version }),
  deleteIdeaComment: (s, campId, id) => send(s, "DELETE", `${f0(campId)}/comments/${enc(id)}`),
  feedbackSettings: (s, campId) => get(s, `${f0(campId)}/settings/effective`),
  feedbackPolls: (s, campId, q) => get(s, `${f0(campId)}/polls${qs(q)}`),
  voteFeedbackPoll: (s, campId, id, optionIds, key) => send(s, "PUT", `${f0(campId)}/polls/${enc(id)}/vote`, { optionIds }, { key }),
  feedbackSurveys: (s, campId, q) => get(s, `${f0(campId)}/surveys${qs(q)}`),
  feedbackSurvey: (s, campId, id) => get(s, `${f0(campId)}/surveys/${enc(id)}`),
  submitSurvey: (s, campId, id, answers, key) => send(s, "POST", `${f0(campId)}/surveys/${enc(id)}/responses`, { answers }, { key }),

  manageIdeas: (s, campId, q) => get(s, `${f0(campId)}/ideas${qs({ ...q, view: "manage" })}`),
  changeIdeaStatus: (s, campId, id, input, version) => send(s, "POST", `${f0(campId)}/ideas/${enc(id)}/status`, input, { version }),
  mergeIdea: (s, campId, id, input, version) => send(s, "POST", `${f0(campId)}/ideas/${enc(id)}/merge`, input, { version }),
  managePolls: (s, campId) => get(s, `${f0(campId)}/polls${qs({ view: "manage", page: 1, limit: 100 })}`),
  createFeedbackPoll: (s, campId, input, key) => send(s, "POST", `${f0(campId)}/polls`, input, { key }),
  closeFeedbackPoll: (s, campId, id, version) => send(s, "POST", `${f0(campId)}/polls/${enc(id)}/close`, undefined, { version }),
  manageSurveys: (s, campId) => get(s, `${f0(campId)}/surveys${qs({ view: "manage", page: 1, limit: 100 })}`),
  createSurvey: (s, campId, title, key) => send(s, "POST", `${f0(campId)}/surveys`, { title }, { key }),
  updateSurvey: (s, campId, id, input, version) => send(s, "PATCH", `${f0(campId)}/surveys/${enc(id)}`, input, { version }),
  publishSurvey: (s, campId, id, version, key) => send(s, "POST", `${f0(campId)}/surveys/${enc(id)}/publish`, undefined, { version, key }),
  closeSurvey: (s, campId, id, version) => send(s, "POST", `${f0(campId)}/surveys/${enc(id)}/close`, undefined, { version }),
  deleteSurvey: (s, campId, id) => send(s, "DELETE", `${f0(campId)}/surveys/${enc(id)}`),
  surveyResults: (s, campId, id) => get(s, `${f0(campId)}/surveys/${enc(id)}/results`),
  manageFeedbackSettings: (s, campId) => get(s, `${f0(campId)}/settings`),
  saveFeedbackSettings: (s, campId, input, version) => send(s, "PUT", `${f0(campId)}/settings`, input, { version }),
  audienceOptions: (s, campId) => get(s, `/camps/${campId}/audiences/options`),
};
