"use server";

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zId, zKey, zVer } from "../common/server";

const level = z.enum(["view", "edit", "manage"]);
const grant = z.object({ principal: z.object({ type: z.enum(["everyone", "role", "committee", "person"]), id: z.string().max(120).optional() }), level });
const access = z.object({ mode: z.enum(["inherit", "custom"]), grants: z.array(grant).max(50) });
const folderName = z.string().trim().min(1, "Enter a folder name up to 80 characters, without slashes.").max(80, "Enter a folder name up to 80 characters, without slashes.").refine((v) => !v.includes("/"), "Enter a folder name up to 80 characters, without slashes.");

export async function createFolderAction(input: unknown) {
  return runAction(
    zCamp.extend({ key: zKey, parentId: zId.nullable(), name: folderName, description: z.string().trim().max(280, "Keep the description under 280 characters.").optional(), access }),
    input,
    (d, s) => api.createDocFolder(s, d.campId, { parentId: d.parentId, name: d.name, description: d.description, access: d.access }, d.key),
  );
}

export async function renameFolderAction(input: unknown) {
  return runAction(zCamp.extend({ folderId: zId, version: zVer, name: folderName }), input, (d, s) => api.updateDocFolder(s, d.campId, d.folderId, { name: d.name }, d.version));
}

export async function folderAccessAction(input: unknown) {
  return runAction(zCamp.extend({ folderId: zId }), input, (d, s) => api.docFolderAccess(s, d.campId, d.folderId));
}

export async function setFolderAccessAction(input: unknown) {
  return runAction(zCamp.extend({ folderId: zId, version: zVer, access }), input, (d, s) => api.setDocFolderAccess(s, d.campId, d.folderId, d.access, d.version));
}

export async function archiveFolderAction(input: unknown) {
  return runAction(zCamp.extend({ folderId: zId, version: zVer, restore: z.boolean() }), input, (d, s) =>
    d.restore ? api.restoreDocFolder(s, d.campId, d.folderId, d.version) : api.archiveDocFolder(s, d.campId, d.folderId, d.version),
  );
}

export async function principalsAction(input: unknown) {
  return runAction(zCamp.extend({ forId: zId, forType: z.enum(["folder", "document"]), q: z.string().max(80).optional() }), input, (d, s) => api.docPrincipals(s, d.campId, { q: d.q, forId: d.forId, forType: d.forType }));
}

export async function createDocumentAction(input: unknown) {
  return runAction(
    zCamp.extend({ key: zKey, folderId: zId, uploadId: zId, name: z.string().trim().min(1, "Enter a name up to 120 characters.").max(120, "Enter a name up to 120 characters."), allowDuplicate: z.boolean().optional() }),
    input,
    (d, s) => api.createDocument(s, d.campId, { folderId: d.folderId, uploadId: d.uploadId, name: d.name, allowDuplicate: d.allowDuplicate }, d.key),
  );
}

export async function updateDocumentAction(input: unknown) {
  return runAction(
    zCamp.extend({
      documentId: zId,
      version: zVer,
      name: z.string().trim().min(1, "Enter a name up to 120 characters.").max(120, "Enter a name up to 120 characters."),
      description: z.string().max(500, "Keep the description under 500 characters."),
    }),
    input,
    (d, s) => api.updateDocument(s, d.campId, d.documentId, { name: d.name, description: d.description }, d.version),
  );
}

export async function newVersionAction(input: unknown) {
  return runAction(
    zCamp.extend({ documentId: zId, version: zVer.optional(), key: zKey, uploadId: zId, note: z.string().trim().min(3, "Say what changed in this version, in 3 to 280 characters.").max(280, "Say what changed in this version, in 3 to 280 characters.") }),
    input,
    // Without a version (upload from a folder row), the current ETag is read first.
    async (d, s) => api.uploadDocumentVersion(s, d.campId, d.documentId, { uploadId: d.uploadId, note: d.note }, d.version ?? (await api.document(s, d.campId, d.documentId)).version, d.key),
  );
}

export async function restoreVersionAction(input: unknown) {
  return runAction(zCamp.extend({ documentId: zId, versionId: zId, version: zVer, key: zKey }), input, (d, s) => api.restoreDocumentVersion(s, d.campId, d.documentId, d.versionId, {}, d.version, d.key));
}

export async function downloadDocumentAction(input: unknown) {
  return runAction(zCamp.extend({ documentId: zId, versionId: zId.optional() }), input, (d, s) => api.documentDownload(s, d.campId, d.documentId, d.versionId));
}

export async function setDocumentAccessAction(input: unknown) {
  return runAction(zCamp.extend({ documentId: zId, version: zVer, access }), input, (d, s) => api.setDocumentAccess(s, d.campId, d.documentId, d.access, d.version));
}

export async function shareDocumentAction(input: unknown) {
  return runAction(
    zCamp.extend({ documentId: zId, key: zKey, grants: z.array(grant).min(1, "Pick at least one person, role or committee."), message: z.string().trim().max(280, "Keep the message under 280 characters.").optional(), notify: z.boolean() }),
    input,
    (d, s) => api.shareDocument(s, d.campId, d.documentId, { grants: d.grants, message: d.message || undefined, notify: d.notify }, d.key),
  );
}

export async function archiveDocumentAction(input: unknown) {
  return runAction(zCamp.extend({ documentId: zId, version: zVer.optional(), restore: z.boolean() }), input, async (d, s) => {
    const version = d.version ?? (await api.document(s, d.campId, d.documentId)).version;
    return d.restore ? api.restoreDocument(s, d.campId, d.documentId, version) : api.archiveDocument(s, d.campId, d.documentId, version);
  });
}
