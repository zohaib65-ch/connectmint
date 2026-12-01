import { redirect } from "next/navigation";

/** /c/[camp] opens the camp's Home. */
export default async function CampIndex({ params }: { params: Promise<{ camp: string }> }) {
  const { camp } = await params;
  redirect(`/c/${encodeURIComponent(camp)}/home`);
}
