"use client";

import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { SecuritySettings, SsoSettings } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { SelectInput, TextArea, TextInput, useAdminWrite } from "./kit";

/** ADM-20: session limits, sign everyone out, single sign-on (Enterprise). */
export function SecurityScreen({ campId, base, timeZone, security, sso, features }: { campId: string; base: string; timeZone: string; security: SecuritySettings; sso: SsoSettings; features: readonly string[] }) {
  const { run, pending, online, errors } = useAdminWrite();
  const [s, setS] = useState(security);
  const [reason, setReason] = useState("");
  const [cfg, setCfg] = useState({ protocol: sso.protocol ?? "saml", metadataUrl: sso.metadataUrl ?? "", clientId: sso.clientId ?? "", clientSecret: "", domains: sso.domains.join(", "), enforce: sso.enforce });
  const ssoBadge = { not_set_up: { s: "draft", l: "Not set up" }, testing: { s: "pending", l: "Testing" }, active: { s: "completed", l: "Required" } } as const;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard title="Sessions">
        <div className="space-y-4">
          <SelectInput id="sec-idle" label="Sign out after inactivity" value={s.idleTimeout} onChange={(v) => setS({ ...s, idleTimeout: v })} options={[{ value: "15m", label: "15 minutes" }, { value: "30m", label: "30 minutes" }, { value: "2h", label: "2 hours" }, { value: "8h", label: "8 hours" }]} />
          <SelectInput id="sec-max" label="Longest session" value={s.maxSession} onChange={(v) => setS({ ...s, maxSession: v })} options={[{ value: "1d", label: "1 day" }, { value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }]} />
          <SelectInput id="sec-inv" label="Invitations expire after" value={s.inviteExpiryDays} onChange={(v) => setS({ ...s, inviteExpiryDays: v })} options={["7", "14", "30"].map((d) => ({ value: d, label: `${d} days` }))} />
          <SelectInput id="sec-code" label="Enrollment codes expire after" value={s.codeExpiryDays} onChange={(v) => setS({ ...s, codeExpiryDays: v })} options={["7", "30", "90"].map((d) => ({ value: d, label: `${d} days` }))} />
          <Button disabled={!online || pending} onClick={() => run(() => adminAction("saveSecuritySettings", campId, { idleTimeout: s.idleTimeout, maxSession: s.maxSession, inviteExpiryDays: s.inviteExpiryDays, codeExpiryDays: s.codeExpiryDays }, security.version), { success: "Security settings saved" })}>
            Save
          </Button>
        </div>
      </SectionCard>

      <SectionCard title="Sign everyone out">
        <p className="text-sm text-muted-foreground">Use this if you think an account was misused. Everyone except you is signed out at once and has to sign in again.</p>
        <ConfirmDialog
          trigger={<Button variant="outline" className="mt-3" disabled={!online || pending}>Sign everyone out</Button>}
          title="Sign everyone out?"
          description="Every member except you is signed out on every device."
          confirmLabel="Sign everyone out"
          tone="destructive"
          requireText="SIGN OUT"
          onConfirm={async () => {
            if (!reason.trim()) return false;
            const r = await run(() => adminAction("signOutAll", campId, reason.trim()));
            if (r) toast.add({ title: `${r.signedOut} people signed out`, type: "success" });
            return !!r;
          }}
        >
          <TextArea id="so-reason" label="Reason (kept in the audit log)" value={reason} onChange={setReason} />
        </ConfirmDialog>
      </SectionCard>

      <div className="lg:col-span-2">
        <SectionCard title="Single sign-on" action={<StatusBadge status={ssoBadge[sso.status].s} label={ssoBadge[sso.status].l} size="sm" />}>
          <PlanGate feature="sso" featureName="Single sign-on" features={features} isAdmin billingHref={`${base}/admin/billing`}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectInput id="sso-proto" label="Protocol" value={cfg.protocol} onChange={(v) => setCfg({ ...cfg, protocol: v as "saml" | "oidc" })} options={[{ value: "saml", label: "SAML 2.0" }, { value: "oidc", label: "OpenID Connect" }]} />
                <TextInput id="sso-url" type="url" label={cfg.protocol === "saml" ? "Metadata URL" : "Issuer URL"} value={cfg.metadataUrl} onChange={(v) => setCfg({ ...cfg, metadataUrl: v })} error={errors.metadataUrl} />
                {cfg.protocol === "oidc" ? (
                  <>
                    <TextInput id="sso-client" label="Client ID" value={cfg.clientId} onChange={(v) => setCfg({ ...cfg, clientId: v })} error={errors.clientId} />
                    <TextInput id="sso-secret" type="password" label="Client secret" description={sso.secretSaved ? "Saved. Leave empty to keep it." : undefined} value={cfg.clientSecret} onChange={(v) => setCfg({ ...cfg, clientSecret: v })} />
                  </>
                ) : null}
                <TextInput id="sso-domains" label="Email domains" description="Comma-separated, e.g. alder.example" value={cfg.domains} onChange={(v) => setCfg({ ...cfg, domains: v })} error={errors.domains} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="sso-enforce" className="flex flex-col items-start gap-0.5 font-normal">
                  <span className="font-medium">Require single sign-on</span>
                  <span className="text-[13px] text-muted-foreground">People with these email domains can only sign in through your provider. Test first.</span>
                </Label>
                <Switch id="sso-enforce" checked={cfg.enforce} onCheckedChange={(v) => setCfg({ ...cfg, enforce: v })} />
              </div>
              {sso.lastTest ? (
                <Alert variant={sso.lastTest.ok ? "default" : "destructive"}>
                  <AlertTitle>{sso.lastTest.ok ? "Last test passed" : "Last test failed"}</AlertTitle>
                  <AlertDescription>
                    {sso.lastTest.message} <DateText value={sso.lastTest.at} format="relative" timeZone={timeZone} />
                  </AlertDescription>
                </Alert>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={!online || pending}
                  onClick={() =>
                    run(() =>
                      adminAction("saveSsoSettings", campId, { protocol: cfg.protocol, metadataUrl: cfg.metadataUrl.trim(), clientId: cfg.clientId || undefined, clientSecret: cfg.clientSecret || undefined, domains: cfg.domains.split(",").map((d) => d.trim()).filter(Boolean), enforce: cfg.enforce }, sso.version),
                      { success: "Single sign-on saved" },
                    )
                  }
                >
                  Save
                </Button>
                <Button variant="outline" disabled={!online || pending || !sso.metadataUrl} onClick={() => run(() => adminAction("testSso", campId), { success: "Test finished" })}>
                  Test connection
                </Button>
              </div>
            </div>
          </PlanGate>
        </SectionCard>
      </div>
    </div>
  );
}
