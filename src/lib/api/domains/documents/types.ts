// Documents domain shapes (docs/api-contract.md § Documents). Folder and document access: inherit from the parent
// folder, or a custom grant list. Anything the caller can't open is a 404.

export type AccessLevel = "view" | "edit" | "manage";
export type PrincipalType = "everyone" | "role" | "committee" | "person";
export type Principal = { type: PrincipalType; id?: string; label: string };
export type Grant = { principal: Principal; level: AccessLevel; source: "inherited" | "direct" };
export type Access = {
  mode: "inherit" | "custom";
  inheritedFrom?: { type: "folder"; id: string; name: string };
  grants: Grant[];
  effectivePeopleCount: number;
  version: number;
};
export type GrantInput = { principal: { type: PrincipalType; id?: string }; level: AccessLevel };
export type AccessInput = { mode: "inherit" | "custom"; grants: GrantInput[] };

export type ItemStatus = "processing" | "active" | "archived";

export type DocumentSummary = {
  id: string;
  name: string;
  contentType: string;
  size: number;
  currentVersion: number;
  updatedAt: string;
  updatedBy: { id: string; name: string };
  status: ItemStatus;
  folder: { id: string; name: string };
};

export type FolderSummary = {
  id: string;
  name: string;
  description?: string;
  documentCount: number;
  updatedAt: string;
  accessSummary?: string;
  myLevel: AccessLevel;
  status: "active" | "archived";
};

export type Folder = FolderSummary & {
  parentId: string | null;
  path: { id: string; name: string }[];
  accessSummary: string;
  permissions: { canUpload: boolean; canCreateFolder: boolean; canManageAccess: boolean; canArchive: boolean };
  version: number;
};

export type DocumentRoot = {
  folders: FolderSummary[];
  recent: DocumentSummary[];
  /** Proposed: documents shared with the caller directly that sit in folders they can't open. */
  shared: DocumentSummary[];
  permissions: { canCreateFolder: boolean };
};

export type DocVersion = {
  id: string;
  number: number;
  uploadedBy: { id: string; name: string };
  uploadedAt: string;
  size: number;
  contentType: string;
  note: string;
  restoredFrom?: number;
  current: boolean;
};

export type DocumentDetail = DocumentSummary & {
  description?: string;
  path: { id: string; name: string }[];
  currentVersionInfo: { id: string; number: number; uploadedBy: { id: string; name: string }; uploadedAt: string; size: number; note: string };
  previewKind: "image" | "pdf" | "none";
  previewImageUrl?: string;
  previewUrl?: string;
  accessSummary: string;
  myLevel: AccessLevel;
  folderArchived: boolean;
  permissions: { canEdit: boolean; canShare: boolean; canManageAccess: boolean; canArchive: boolean };
  version: number;
};

export type DocAuditEntry = { id: string; at: string; actor: { name: string }; action: string; detail?: string };

export type ChildrenQuery = { q?: string; sort?: "name" | "updated" | "size"; type?: string; status?: "active" | "archived"; page: number; limit: number };
export type SearchQuery = { q?: string; type?: string; folderId?: string; updatedFrom?: string; updatedTo?: string; status?: "active" | "archived"; page: number; limit: number };
export type PrincipalOption = { type: PrincipalType; id?: string; label: string; memberCount?: number; maxLevel: AccessLevel };

export type NewDocumentInput = { folderId: string; uploadId: string; name: string; description?: string; /** Proposed: upload even when the file matches an existing one. */ allowDuplicate?: boolean };
