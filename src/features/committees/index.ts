// Public surface of the committees feature for other features (meetings, volunteers, reports, documents).
// Server-only helpers come from ./api; components are safe to render from Server Components.
export { loadCommitteeWorkspace, getCommittee, type CommitteeWorkspace, type WorkspaceResolution } from "./api";
export { CommitteeWorkspaceGate, CommitteesGate } from "./components/Gates";
export { CommitteeIcon } from "./components/CommitteeIcon";
export { LinkedCommitteeNotice } from "./components/WorkspaceHeader";
export { roleLabels as committeeRoleLabels, typeLabels as committeeTypeLabels } from "./copy";
