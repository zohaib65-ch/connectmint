import type { ReactNode } from "react";

/** Public auth routes. Each page picks its chrome: AuthFrame (card) or WizardShell (AUTH-06, AUTH-07 in setup). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-svh bg-background">{children}</div>;
}
