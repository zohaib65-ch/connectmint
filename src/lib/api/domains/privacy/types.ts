// Privacy settings (ACC-02, ONB-02) and children's visibility. Read by the directory, which must honour them.

export type DirectoryListing = "listed" | "hidden";
export type MessageAudience = "everyone" | "groups" | "admins";
export type VisibleField = "photo" | "houseNumber" | "phone" | "email" | "bio" | "interests" | "householdNames";

export const VISIBLE_FIELDS: { key: VisibleField; label: string }[] = [
  { key: "photo", label: "Photo" },
  { key: "houseNumber", label: "House number" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "bio", label: "Bio" },
  { key: "interests", label: "Interests" },
  { key: "householdNames", label: "Household members' names" },
];

export type PrivacySettings = {
  directory: DirectoryListing;
  fields: Record<VisibleField, boolean>;
  messageAudience: MessageAudience;
  /** Opaque version for If-Match; a stale one answers 412. */
  etag: string;
};

export type ChildVisibility = { childId: string; firstName: string; age: number; showName: boolean; showAge: boolean };
export type ChildrenVisibility = { children: ChildVisibility[]; etag: string };
