import { SparklesIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";

/**
 * The Connect AI entry point inside a module (Household, Bus roster, Finance, Welcome). It opens the matching agent
 * in AI-02 instead of repeating the assistant inside the module. Shown only when the camp has the `ai` feature.
 */
export function AskAssistantLink({ href, label }: { href: string; label: string }) {
  return (
    <ButtonLink href={href} variant="outline" size="sm">
      <SparklesIcon aria-hidden />
      {label}
    </ButtonLink>
  );
}
