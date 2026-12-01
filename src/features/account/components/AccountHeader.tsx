import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";

/** Sub-page header with a way back to My account (the mobile hub). */
export function AccountHeader({
  base,
  title,
  description,
  actions,
}: {
  base: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      title={title}
      description={description}
      actions={actions}
      breadcrumbs={[{ label: "My account", href: `${base}/account` }, { label: title }]}
    />
  );
}
