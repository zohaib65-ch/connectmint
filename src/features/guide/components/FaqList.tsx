"use client";

import { useEffect, useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { GuideFaq } from "@/lib/api/domains/guide/types";

/** One question open at a time; `#faq-{id}` opens that question. Answers are rendered by the server. */
export function FaqList({ faqs, answers }: { faqs: GuideFaq[]; answers: Record<string, React.ReactNode> }) {
  const [open, setOpen] = useState<string[]>([]);
  useEffect(() => {
    const id = window.location.hash.startsWith("#faq-") ? window.location.hash.slice(5) : "";
    if (id && faqs.some((f) => f.id === id)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL hash once after hydration
      setOpen([id]);
      document.getElementById(`faq-${id}`)?.scrollIntoView({ block: "start" });
    }
  }, [faqs]);
  return (
    <Accordion value={open} onValueChange={(v) => setOpen((v as string[]).slice(-1))} className="rounded-card border bg-card shadow-card">
      {faqs.map((f) => (
        <AccordionItem key={f.id} value={f.id} id={`faq-${f.id}`} className="px-4">
          <AccordionTrigger className="min-h-11 text-base">{f.question}</AccordionTrigger>
          <AccordionContent>{answers[f.id]}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
