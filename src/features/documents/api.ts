import "server-only";
import { api } from "@/lib/api";
import type { ChildrenQuery, SearchQuery } from "@/lib/api/domains/documents/types";
import { load } from "../common/server";

// Server Component loaders for DOC-01…03.

export const PAGE_SIZE = 12;

export const getLibrary = (campId: string, search: SearchQuery | null) =>
  load(async (s) => {
    const [root, results] = await Promise.all([api.documentRoot(s, campId), search ? api.searchDocuments(s, campId, search) : null]);
    return { root, results };
  });

export const getFolder = (campId: string, folderId: string, q: ChildrenQuery) =>
  load(async (s) => {
    const folder = await api.docFolder(s, campId, folderId);
    const [children, parent] = await Promise.all([api.docFolderChildren(s, campId, folderId, q), folder.parentId ? api.docFolder(s, campId, folder.parentId).catch(() => null) : null]);
    return { folder, children, parentName: parent?.name ?? "Documents" };
  });

export const getDocument = (campId: string, documentId: string) =>
  load(async (s) => {
    const doc = await api.document(s, campId, documentId);
    const [versions, access, activity] = await Promise.all([api.documentVersions(s, campId, documentId), api.documentAccess(s, campId, documentId), api.documentActivity(s, campId, documentId)]);
    return { doc, versions: versions.items, access, activity: activity.items };
  });
