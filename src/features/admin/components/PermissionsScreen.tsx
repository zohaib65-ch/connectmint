"use client";

import { LockIcon, ShieldAlertIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PermissionMatrix } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { FilterSelect, useAdminWrite } from "./kit";

/** ADM-12: role × permission matrix. Locked cells can't change; sensitive changes ask for confirmation. */
export function PermissionsScreen({ campId, data }: { campId: string; data: PermissionMatrix }) {
  const { run, pending, online } = useAdminWrite();
  const [role, setRole] = useState<string>(data.roles[0]?.key ?? "resident");
  const [grants, setGrants] = useState<Record<string, string[]>>(data.grants);
  const sensitive = useMemo(() => new Set(data.groups.flatMap((g) => g.permissions.filter((p) => p.sensitive).map((p) => p.key))), [data]);
  const changes = data.roles.flatMap((r) => {
    const before = new Set(data.grants[r.key] ?? []);
    const after = new Set(grants[r.key] ?? []);
    return [...new Set([...before, ...after])].filter((k) => before.has(k) !== after.has(k)).map((k) => ({ role: r.label, key: k, on: after.has(k) }));
  });
  const sensitiveChanges = changes.filter((c) => sensitive.has(c.key));
  const lockOf = (r: string, k: string) => data.locked.find((l) => l.role === r && l.key === k);
  const toggle = (k: string, on: boolean) => setGrants((g) => ({ ...g, [role]: on ? [...(g[role] ?? []), k] : (g[role] ?? []).filter((x) => x !== k) }));
  const save = () => run(() => adminAction("savePermissionMatrix", campId, grants, data.version), { success: "Permissions saved. People's access updates on their next page load." });
  const current = data.roles.find((r) => r.key === role);
  const labelOf = (k: string) => data.groups.flatMap((g) => g.permissions).find((p) => p.key === k)?.label ?? k;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FilterSelect label="Role" value={role} onChange={setRole} options={data.roles.map((r) => ({ value: r.key, label: `${r.label} (${r.people})` }))} />
        <div className="flex gap-2">
          <Button variant="outline" disabled={!changes.length || pending} onClick={() => setGrants(data.grants)}>
            Discard changes
          </Button>
          {sensitiveChanges.length ? (
            <ConfirmDialog
              trigger={<Button disabled={!online || pending}>Save {changes.length} changes</Button>}
              title="Change sensitive permissions?"
              description={sensitiveChanges.map((c) => `${c.role}: ${c.on ? "can now" : "can no longer"} ${labelOf(c.key).toLowerCase()}`).join(". ") + "."}
              confirmLabel="Save changes"
              onConfirm={async () => !!(await save())}
            />
          ) : (
            <Button disabled={!online || pending || !changes.length} onClick={save}>
              {changes.length ? `Save ${changes.length} changes` : "Save"}
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {current ? `${current.label}: ${current.people} ${current.people === 1 ? "person" : "people"}.` : null} Coordinators also get what their delegations allow, and committee chairs what their committee allows.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.groups.map((g) => (
          <SectionCard key={g.area} title={g.area}>
            <ul className="divide-y">
              {g.permissions.map((p) => {
                const lock = lockOf(role, p.key);
                const id = `perm-${role}-${p.key}`;
                const on = (grants[role] ?? []).includes(p.key);
                return (
                  <li key={p.key} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <Label htmlFor={id} className="flex flex-wrap items-center gap-2 font-normal">
                      {p.label}
                      {p.sensitive ? (
                        <Badge variant="outline" className="gap-1">
                          <ShieldAlertIcon aria-hidden className="size-3" />
                          Sensitive
                        </Badge>
                      ) : null}
                    </Label>
                    {lock ? (
                      <Tooltip>
                        <TooltipTrigger render={<span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground" />}>
                          <LockIcon aria-hidden className="size-3.5" />
                          <span className="sr-only">Locked: </span>
                          <Switch id={id} checked={on} disabled aria-describedby={`${id}-why`} />
                        </TooltipTrigger>
                        <TooltipContent id={`${id}-why`}>{lock.reason}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <Switch id={id} checked={on} onCheckedChange={(v) => toggle(p.key, v)} disabled={!online} />
                    )}
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
