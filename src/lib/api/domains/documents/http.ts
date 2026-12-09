import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { DocumentsApi } from "./contract";

const c = (campId: string) => `/camps/${campId}/documents`;
const fo = (campId: string, id: string) => `${c(campId)}/folders/${enc(id)}`;
const dc = (campId: string, id: string) => `${c(campId)}/${enc(id)}`;

export const documentsHttp: DocumentsApi = {
  documentRoot: (s, campId) => get(s, `${c(campId)}/root`),
  searchDocuments: (s, campId, q) => get(s, `${c(campId)}/search${qs(q)}`),
  createDocFolder: (s, campId, input, key) => send(s, "POST", `${c(campId)}/folders`, input, { key }),
  docFolder: (s, campId, id) => get(s, fo(campId, id)),
  docFolderChildren: (s, campId, id, q) => get(s, `${fo(campId, id)}/children${qs(q)}`),
  updateDocFolder: (s, campId, id, input, version) => send(s, "PATCH", fo(campId, id), input, { version }),
  docFolderAccess: (s, campId, id) => get(s, `${fo(campId, id)}/access`),
  setDocFolderAccess: (s, campId, id, input, version) => send(s, "PUT", `${fo(campId, id)}/access`, input, { version }),
  archiveDocFolder: (s, campId, id, version) => send(s, "POST", `${fo(campId, id)}/archive`, undefined, { version }),
  restoreDocFolder: (s, campId, id, version) => send(s, "POST", `${fo(campId, id)}/restore`, undefined, { version }),
  docPrincipals: (s, campId, q) => get(s, `${c(campId)}/principals${qs(q)}`),
  createDocument: (s, campId, input, key) => send(s, "POST", c(campId), input, { key }),
  document: (s, campId, id) => get(s, dc(campId, id)),
  updateDocument: (s, campId, id, input, version) => send(s, "PATCH", dc(campId, id), input, { version }),
  documentVersions: (s, campId, id) => get(s, `${dc(campId, id)}/versions`),
  uploadDocumentVersion: (s, campId, id, input, version, key) => send(s, "POST", `${dc(campId, id)}/versions`, input, { version, key }),
  restoreDocumentVersion: (s, campId, id, vId, input, version, key) => send(s, "POST", `${dc(campId, id)}/versions/${enc(vId)}/restore`, input, { version, key }),
  documentDownload: (s, campId, id, versionId) => get(s, `${dc(campId, id)}/download${qs({ versionId })}`),
  documentAccess: (s, campId, id) => get(s, `${dc(campId, id)}/access`),
  setDocumentAccess: (s, campId, id, input, version) => send(s, "PUT", `${dc(campId, id)}/access`, input, { version }),
  shareDocument: (s, campId, id, input, key) => send(s, "POST", `${dc(campId, id)}/share`, input, { key }),
  archiveDocument: (s, campId, id, version) => send(s, "POST", `${dc(campId, id)}/archive`, undefined, { version }),
  restoreDocument: (s, campId, id, version) => send(s, "POST", `${dc(campId, id)}/restore`, undefined, { version }),
  documentActivity: (s, campId, id) => get(s, `${dc(campId, id)}/activity`),
};
