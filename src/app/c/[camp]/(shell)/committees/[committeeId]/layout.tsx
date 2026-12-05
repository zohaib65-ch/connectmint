import type { ReactNode } from "react";
import { Suspense } from "react";
import { loadCommitteeWorkspace } from "@/features/committees/api";
import { WorkspaceHeader, WorkspaceHeaderSkeleton } from "@/features/committees/components/WorkspaceHeader";

type Params = Promise<{ camp: string; committeeId: string }>;

async function Chrome({ params }: { params: Params }) {
  const { camp, committeeId } = await params;
  const r = await loadCommitteeWorkspace(camp, committeeId);
  // Failures render nothing here: each page shows its own denial or error, so the page segment always renders.
  if (!r.ok) return null;
  return <WorkspaceHeader committee={r.ws.committee} base={r.ws.base} canOpenWorkspace={r.ws.canOpenWorkspace} />;
}

/** Committee workspace chrome (header and tabs), shared by every page under the committee. */
export default function CommitteeWorkspaceLayout({ children, params }: { children: ReactNode; params: Params }) {
  return (
    <div className="w-full">
      <Suspense fallback={<WorkspaceHeaderSkeleton />}>
        <Chrome params={params} />
      </Suspense>
      {children}
    </div>
  );
}
