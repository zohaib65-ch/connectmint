import { TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Form-level error Alert; shows the request id when the server gave one. */
export function FormAlert({ messages, requestId }: { messages: string[]; requestId?: string }) {
  if (!messages.length) return null;
  return (
    <Alert variant="destructive" className="bg-destructive-soft">
      <TriangleAlertIcon aria-hidden />
      <AlertDescription>
        {messages.map((m) => (
          <p key={m} className="text-foreground">
            {m}
          </p>
        ))}
        {requestId ? <span className="block tabular text-muted-foreground">Reference {requestId}</span> : null}
      </AlertDescription>
    </Alert>
  );
}

/** The amber "review and save again" notice (412 on privacy, 422 unknown_interest on interests). */
export function AttentionAlert({ children }: { children: React.ReactNode }) {
  return (
    <Alert className="border-attention bg-attention-soft">
      <AlertDescription className="text-foreground">{children}</AlertDescription>
    </Alert>
  );
}
