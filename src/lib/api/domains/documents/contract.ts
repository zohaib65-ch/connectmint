import type { Session } from "../../contract";
import type {
  Access,
  AccessInput,
  ChildrenQuery,
  DocAuditEntry,
  DocumentDetail,
  DocumentRoot,
  DocumentSummary,
  DocVersion,
  Folder,
  FolderSummary,
  GrantInput,
  NewDocumentInput,
  PrincipalOption,
  SearchQuery,
} from "./types";

export interface DocumentsApi {
  // GET /camps/{campId}/documents/root
  documentRoot(session: Session, campId: string): Promise<DocumentRoot>;
  // GET /camps/{campId}/documents/search
  searchDocuments(session: Session, campId: string, q: SearchQuery): Promise<{ items: DocumentSummary[]; total: number }>;
  // POST /camps/{campId}/documents/folders
  createDocFolder(session: Session, campId: string, input: { parentId: string | null; name: string; description?: string; access: AccessInput }, key: string): Promise<Folder>;
  // GET /camps/{campId}/documents/folders/{folderId}
  docFolder(session: Session, campId: string, folderId: string): Promise<Folder>;
  // GET /camps/{campId}/documents/folders/{folderId}/children
  docFolderChildren(session: Session, campId: string, folderId: string, q: ChildrenQuery): Promise<{ folders: FolderSummary[]; items: DocumentSummary[]; total: number }>;
  // PATCH /camps/{campId}/documents/folders/{folderId}
  updateDocFolder(session: Session, campId: string, folderId: string, input: { name?: string; description?: string }, version: number): Promise<Folder>;
  // GET/PUT /camps/{campId}/documents/folders/{folderId}/access
  docFolderAccess(session: Session, campId: string, folderId: string): Promise<Access>;
  setDocFolderAccess(session: Session, campId: string, folderId: string, input: AccessInput, version: number): Promise<Access & { removedPeopleCount: number }>;
  // POST /camps/{campId}/documents/folders/{folderId}/archive | restore
  archiveDocFolder(session: Session, campId: string, folderId: string, version: number): Promise<Folder>;
  restoreDocFolder(session: Session, campId: string, folderId: string, version: number): Promise<Folder>;
  // GET /camps/{campId}/documents/principals
  docPrincipals(session: Session, campId: string, q: { q?: string; forId: string; forType: "folder" | "document" }): Promise<{ items: PrincipalOption[] }>;
  // POST /camps/{campId}/documents
  createDocument(session: Session, campId: string, input: NewDocumentInput, key: string): Promise<DocumentDetail>;
  // GET/PATCH /camps/{campId}/documents/{documentId}
  document(session: Session, campId: string, documentId: string): Promise<DocumentDetail>;
  updateDocument(session: Session, campId: string, documentId: string, input: { name?: string; description?: string }, version: number): Promise<DocumentDetail>;
  // GET/POST /camps/{campId}/documents/{documentId}/versions
  documentVersions(session: Session, campId: string, documentId: string): Promise<{ items: DocVersion[]; total: number }>;
  uploadDocumentVersion(session: Session, campId: string, documentId: string, input: { uploadId: string; note: string }, version: number, key: string): Promise<{ version: DocVersion; document: DocumentDetail }>;
  // POST /camps/{campId}/documents/{documentId}/versions/{versionId}/restore
  restoreDocumentVersion(session: Session, campId: string, documentId: string, versionId: string, input: { note?: string }, version: number, key: string): Promise<DocVersion>;
  // GET /camps/{campId}/documents/{documentId}/download
  documentDownload(session: Session, campId: string, documentId: string, versionId?: string): Promise<{ url: string; fileName: string; contentType: string; expiresAt: string }>;
  // GET/PUT /camps/{campId}/documents/{documentId}/access
  documentAccess(session: Session, campId: string, documentId: string): Promise<Access>;
  setDocumentAccess(session: Session, campId: string, documentId: string, input: AccessInput, version: number): Promise<Access & { removedPeopleCount: number }>;
  // POST /camps/{campId}/documents/{documentId}/share
  shareDocument(session: Session, campId: string, documentId: string, input: { grants: GrantInput[]; message?: string; notify: boolean }, key: string): Promise<Access>;
  // POST /camps/{campId}/documents/{documentId}/archive | restore
  archiveDocument(session: Session, campId: string, documentId: string, version: number): Promise<DocumentDetail>;
  restoreDocument(session: Session, campId: string, documentId: string, version: number): Promise<DocumentDetail>;
  // GET /camps/{campId}/documents/{documentId}/activity
  documentActivity(session: Session, campId: string, documentId: string): Promise<{ items: DocAuditEntry[]; total: number }>;
}
