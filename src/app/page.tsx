import { redirect } from "next/navigation";

/** "/" is routed by src/proxy.ts (signed out → /login; signed in → last camp's Home). This is only a fallback. */
export default function RootPage() {
  redirect("/login");
}
