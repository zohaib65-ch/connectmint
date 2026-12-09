"use client";

import { Controller, type Control } from "react-hook-form";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { Switch } from "@/components/ui/switch";
import type { ChildVisibility } from "@/lib/api/domains/privacy/types";
import type { PrivacyValues } from "../schemas";

const SWITCHES = [
  { key: "showName", label: "Show name" },
  { key: "showAge", label: "Show age" },
] as const;

/**
 * Per-child "Show name" and "Show age" switches for guardians (test 37). Data comes only from the NetworkOnly
 * children-visibility endpoint; names are never put in URLs, keys sent to caches, or logs. Each switch is named
 * "Show name for Layla" (visible label plus sr-only child name) via aria-labelledby, as Base UI switches need.
 */
export function ChildVisibilityForm({ control, items }: { control: Control<PrivacyValues>; items: ChildVisibility[] }) {
  return (
    <FieldSet>
      <FieldLegend>Your children</FieldLegend>
      <FieldDescription>
        Only authorised roles, such as camp admins and your children&apos;s coordinators, can see what you turn on. Children&apos;s details
        never appear in the public directory.
      </FieldDescription>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Your children show here once your household record lists them.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((child, i) => (
            <div key={child.childId} className="rounded-card border bg-card p-4 shadow-card" data-testid="child-visibility">
              <FieldSet className="gap-4">
                <FieldLegend className="sr-only">
                  {child.firstName}, {child.age}
                </FieldLegend>
                <div aria-hidden className="flex items-center gap-3 border-b pb-3">
                  <InitialsAvatar name={child.firstName} size={40} />
                  <div className="flex flex-col">
                    <span className="font-semibold">{child.firstName}</span>
                    <span className="text-sm text-muted-foreground">Age {child.age}</span>
                  </div>
                </div>
                <FieldGroup className="gap-3">
                  {SWITCHES.map(({ key, label }) => (
                    <Controller
                      key={key}
                      name={`children.${i}.${key}`}
                      control={control}
                      render={({ field }) => (
                        <Field orientation="horizontal">
                          <FieldContent>
                            <FieldLabel id={`${field.name}-label`} htmlFor={field.name}>
                              {label}
                              <span className="sr-only"> for {child.firstName}</span>
                            </FieldLabel>
                          </FieldContent>
                          <Switch
                            id={field.name}
                            checked={Boolean(field.value)}
                            onCheckedChange={field.onChange}
                            aria-labelledby={`${field.name}-label`}
                          />
                        </Field>
                      )}
                    />
                  ))}
                </FieldGroup>
              </FieldSet>
            </div>
          ))}
        </div>
      )}
    </FieldSet>
  );
}
