import { Badge } from "@/components/ui/badge";
import type { RoleKey } from "@/lib/api/types";
import type { Access } from "@/lib/permissions/access";
import { roleLabels } from "@/lib/permissions/keys";

/** "Your roles in [camp]" from GET …/me/access. */
export function RoleBadges({ access, campName }: { access: Access; campName: string }) {
  const labels = [...new Set(access.roles.map((r) => roleLabels[r.role as RoleKey] ?? r.role))];
  return (
    <section aria-labelledby="roles-title" className="space-y-3">
      <h2 id="roles-title" className="text-lg">
        Your roles in {campName}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {labels.map((label) => (
          <li key={label}>
            <Badge variant="secondary" className="h-7 px-2.5 text-[13px]">
              {label}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
