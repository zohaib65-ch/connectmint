import { redirect } from "next/navigation";

/** Recognition is part of Profile in the standalone Staff workspace (shared staff screens link here). */
export default async function StaffWorkRecognitionPage({ params }: { params: Promise<{ household: string }> }) {
  const { household } = await params;
  redirect(`/homeconnect/work/${encodeURIComponent(household)}/profile#recognition`);
}
