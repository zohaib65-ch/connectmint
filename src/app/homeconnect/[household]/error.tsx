"use client";

import { SectionError } from "@/components/layout/SectionStates";

export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <SectionError {...props} />;
}
