import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Problem } from "@/lib/api/problem";

/** Form-level Alert for a problem that isn't a field error. Polite live region so the message is announced. */
export function FormAlert({
  title,
  message,
  problem,
  children,
}: {
  title: string;
  message?: string;
  problem?: Problem;
  children?: React.ReactNode;
}) {
  return (
    <Alert variant="destructive" className="bg-destructive-soft" aria-live="polite">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="space-y-2">
        {message ? <p className="text-foreground">{message}</p> : null}
        {problem?.requestId && problem.status >= 500 ? (
          <p className="tabular text-muted-foreground">Reference {problem.requestId}</p>
        ) : null}
        {children}
      </AlertDescription>
    </Alert>
  );
}
