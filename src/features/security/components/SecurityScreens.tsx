"use client";

// Two-step verification (MFA) and signed file links (M4 Batch 6). One component set for all three apps:
// - MfaCard: status, set up with an authenticator app (QR code or key), backup codes shown once, new codes, turn off
//   (refused for roles that require it);
// - MfaChallengeForm: the step after a password sign-in (authenticator code or one backup code);
// - SignedFileLink: asks the server for a short-lived signed URL, then opens it; nothing links to a raw file URL.

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CopyIcon, DownloadIcon, FileIcon, KeyRoundIcon, ShieldAlertIcon, ShieldCheckIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { MfaSetup, MfaStatus } from "@/lib/api/domains/security/types";
import { cn } from "@/lib/utils";
import { confirmMfaSetupAction, disableMfaAction, regenerateBackupCodesAction, signFileAction, startMfaSetupAction, verifyMfaAction } from "../actions";

const OFFLINE = "You're offline. Connect to change two-step verification.";
const demoHint = process.env.NEXT_PUBLIC_API_MODE !== "real";
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function CodeInput({ id, value, onChange, error, label = "Code", allowBackup }: { id: string; value: string; onChange: (v: string) => void; error?: string; label?: string; allowBackup?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={allowBackup ? "text" : "numeric"}
        autoComplete="one-time-code"
        maxLength={12}
        className="h-12 max-w-56 font-mono text-lg tracking-widest"
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {allowBackup ? "The 6-digit code from your authenticator app, or one of your backup codes." : "The 6-digit code from your authenticator app."}
        {demoHint ? " Demo mode: use 123456." : null}
      </p>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function useCodeAction() {
  const online = useOnline();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const go = <T,>(call: () => Promise<{ ok: true; data: T } | { ok: false; problem: { status: number; detail?: string; title?: string; errors?: { message: string }[] } }>, done: (d: T) => void) => {
    if (!online) return setError(OFFLINE);
    start(async () => {
      setError(undefined);
      const r = await call();
      if (r.ok) return done(r.data);
      setError(r.problem.errors?.[0]?.message ?? r.problem.detail ?? r.problem.title ?? "That didn't work. Try again.");
    });
  };
  return { pending, error, setError, go, online };
}

/** Backup codes, shown once: copy or download as a text file. */
function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.add({ title: "Backup codes copied", type: "success" });
    } catch {
      toast.add({ title: "Couldn't copy", description: "Select the codes and copy them yourself.", type: "error" });
    }
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`CollabMint backup codes\nEach code works once.\n\n${text}\n`], { type: "text/plain" }));
    a.download = "collabmint-backup-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="space-y-3">
      <Alert className="border-attention bg-attention-soft">
        <KeyRoundIcon aria-hidden />
        <AlertTitle>Save these backup codes now</AlertTitle>
        <AlertDescription className="text-foreground">Each code works once if you lose your phone. You won&apos;t see them again.</AlertDescription>
      </Alert>
      <ul aria-label="Backup codes" className="grid grid-cols-2 gap-2 rounded-card border bg-muted/40 p-3 font-mono text-sm sm:grid-cols-4">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={copy}>
          <CopyIcon aria-hidden /> Copy
        </Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={download}>
          <DownloadIcon aria-hidden /> Download
        </Button>
      </div>
    </div>
  );
}

export function MfaCard({ status }: { status: MfaStatus }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<null | "setup" | "codes" | "off">(null);
  const close = () => {
    setDialog(null);
    router.refresh();
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {status.enrolled ? <ShieldCheckIcon aria-hidden className="size-4 text-success" /> : <ShieldAlertIcon aria-hidden className="size-4 text-attention" />}
          Two-step verification
          <Badge variant={status.enrolled ? "secondary" : "outline"}>{status.enrolled ? "On" : "Off"}</Badge>
          {status.required ? <Badge variant="outline">Required for your role</Badge> : null}
        </CardTitle>
        <CardDescription>
          {status.enrolled
            ? `Authenticator app since ${fmt(status.enrolledOn!)}. ${status.backupCodesLeft} backup code${status.backupCodesLeft === 1 ? "" : "s"} left.`
            : "After your password, sign-in asks for a code from an authenticator app on your phone."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {status.required ? (
          <p className="text-sm text-muted-foreground">
            Required because you are: {status.reasons.join("; ")}.
          </p>
        ) : null}
        {status.required && !status.enrolled ? (
          <Alert className="border-attention bg-attention-soft" role="status">
            <AlertTitle>Set this up within {status.graceDaysLeft} days</AlertTitle>
            <AlertDescription className="text-foreground">Owners, admins and finance roles protect other people&apos;s data, so they need a second step at sign-in.</AlertDescription>
          </Alert>
        ) : null}
        {status.enrolled && status.backupCodesLeft <= 2 ? (
          <Alert className="border-attention bg-attention-soft" role="status">
            <AlertDescription className="text-foreground">You&apos;re running low on backup codes. Get a new set.</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {status.enrolled ? (
            <>
              <Button className="min-h-11" variant="outline" onClick={() => setDialog("codes")}>
                Get new backup codes
              </Button>
              {!status.required ? (
                <Button className="min-h-11" variant="outline" onClick={() => setDialog("off")}>
                  Turn off
                </Button>
              ) : null}
            </>
          ) : (
            <Button className="min-h-11" onClick={() => setDialog("setup")}>
              Set up two-step verification
            </Button>
          )}
        </div>
      </CardContent>
      {dialog === "setup" ? <SetupDialog onClose={close} /> : null}
      {dialog === "codes" ? <CodeDialog mode="codes" onClose={close} /> : null}
      {dialog === "off" ? <CodeDialog mode="off" onClose={close} /> : null}
    </Card>
  );
}

function SetupDialog({ onClose }: { onClose: () => void }) {
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const { pending, error, go, online } = useCodeAction();
  const [starting, startSetup] = useTransition();
  const [startError, setStartError] = useState<string>();
  const begin = () =>
    startSetup(async () => {
      setStartError(undefined);
      const r = await startMfaSetupAction();
      if (r.ok) setSetup(r.data);
      else setStartError(r.problem.detail ?? "We couldn't start the setup. Try again.");
    });
  const footer = codes ? (
    <Button className="min-h-11" onClick={onClose}>
      I&apos;ve saved my codes
    </Button>
  ) : setup ? (
    <SubmitButton pending={pending} disabled={!online} onClick={() => go(() => confirmMfaSetupAction({ code }), (d) => setCodes(d.backupCodes))}>
      Turn on
    </SubmitButton>
  ) : (
    <SubmitButton pending={starting} disabled={!online} onClick={begin}>
      Start
    </SubmitButton>
  );
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title="Set up two-step verification" description="Use any authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password." footer={footer}>
      {codes ? (
        <BackupCodes codes={codes} />
      ) : setup ? (
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Open your authenticator app and add an account.</li>
            <li>Scan this QR code, or enter the key by hand.</li>
            <li>Type the 6-digit code the app shows.</li>
          </ol>
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <Image src={setup.qrDataUrl} alt={`QR code to add CollabMint (${setup.account}) to an authenticator app`} width={160} height={160} unoptimized className="rounded-card border bg-card p-1" />
            <div className="min-w-0 space-y-1 text-sm">
              <p className="text-muted-foreground">Key for {setup.account}</p>
              <p className="font-mono break-all">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</p>
            </div>
          </div>
          <CodeInput id="mfa-setup-code" value={code} onChange={setCode} error={error} />
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p>You&apos;ll need your phone with an authenticator app. Setup takes about a minute.</p>
          {!online ? <p role="alert" className="text-destructive">{OFFLINE}</p> : null}
          {startError ? <p role="alert" className="text-destructive">{startError}</p> : null}
        </div>
      )}
    </ResponsiveDialog>
  );
}

function CodeDialog({ mode, onClose }: { mode: "codes" | "off"; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const { pending, error, go, online } = useCodeAction();
  const submit = () =>
    mode === "codes"
      ? go(() => regenerateBackupCodesAction({ code }), (d) => setCodes(d.backupCodes))
      : go(() => disableMfaAction({ code }), () => {
          toast.add({ title: "Two-step verification is off", type: "success" });
          onClose();
        });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={mode === "codes" ? "Get new backup codes" : "Turn off two-step verification"}
      description={mode === "codes" ? "Your old backup codes stop working as soon as you get new ones." : "Sign-in will only ask for your password."}
      footer={
        codes ? (
          <Button className="min-h-11" onClick={onClose}>
            I&apos;ve saved my codes
          </Button>
        ) : (
          <SubmitButton pending={pending} disabled={!online} variant={mode === "off" ? "destructive" : "default"} onClick={submit}>
            {mode === "codes" ? "Get new codes" : "Turn off"}
          </SubmitButton>
        )
      }
    >
      {codes ? <BackupCodes codes={codes} /> : <CodeInput id={`mfa-${mode}-code`} value={code} onChange={setCode} error={error} allowBackup={mode === "off"} />}
    </ResponsiveDialog>
  );
}

/** The two-step challenge after a password sign-in. */
export function MfaChallengeForm({ next, backupCodesLeft }: { next: string | null; backupCodesLeft: number }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const { pending, error, setError, go, online } = useCodeAction();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim().length < 6) return setError(useBackup ? "Enter one of your backup codes." : "Enter the 6-digit code.");
        go(() => verifyMfaAction({ code, next }), (d) => {
          if (d.backupCodeUsed) toast.add({ title: "Backup code used", description: "That code won't work again. Get new codes in your security settings.", type: "success" });
          router.replace(d.to);
        });
      }}
    >
      {!online ? (
        <Alert role="status">
          <AlertDescription>You&apos;re offline. Connect to finish signing in.</AlertDescription>
        </Alert>
      ) : null}
      <CodeInput id="mfa-code" label={useBackup ? "Backup code" : "Authentication code"} value={code} onChange={setCode} error={error} allowBackup={useBackup} />
      <SubmitButton type="submit" pending={pending} disabled={!online} className="w-full">
        Verify and continue
      </SubmitButton>
      <Button type="button" variant="link" className="min-h-11 px-0" disabled={backupCodesLeft === 0 && !useBackup} onClick={() => { setUseBackup((b) => !b); setCode(""); setError(undefined); }}>
        {useBackup ? "Use a code from my authenticator app" : backupCodesLeft > 0 ? "Use a backup code instead" : "No backup codes left"}
      </Button>
    </form>
  );
}

/**
 * Opens a file through a short-lived signed URL. The raw URL never goes in the page's links; each click asks the
 * server to sign it (5 minutes), then opens it in a new tab. Offline, the link is disabled with the reason.
 */
/** Imperative version for menus: returns open(url). */
export function useSignedOpen() {
  return (url: string) => {
    const tab = window.open("", "_blank");
    void signFileAction({ url }).then((r) => {
      if (r.ok && tab) {
        tab.opener = null;
        tab.location.href = r.data.url;
      } else {
        tab?.close();
        toast.add({ title: "Couldn't open the file", description: r.ok ? "Allow pop-ups for this site, then try again." : (r.problem.detail ?? "Try again."), type: "error" });
      }
    });
  };
}

export function SignedFileLink({ url, name, label, className, variant = "link" }: { url: string; name: string; label?: string; className?: string; variant?: "link" | "button" }) {
  const online = useOnline();
  const [pending, start] = useTransition();
  const open = () =>
    start(async () => {
      // Open the tab synchronously (popup blockers), then point it at the signed URL.
      const tab = window.open("", "_blank");
      const r = await signFileAction({ url });
      if (r.ok && tab) {
        tab.opener = null;
        tab.location.href = r.data.url;
        return;
      }
      tab?.close();
      toast.add({ title: "Couldn't open the file", description: r.ok ? "Allow pop-ups for this site, then try again." : (r.problem.detail ?? "Try again."), type: "error" });
    });
  return (
    <Button
      type="button"
      variant={variant === "button" ? "outline" : "link"}
      className={cn(variant === "link" ? "h-auto min-h-11 gap-1 px-0 sm:min-h-0" : "min-h-11", className)}
      onClick={open}
      disabled={!online || pending}
      aria-busy={pending}
      title={online ? "Opens a secure link that expires in 5 minutes" : "You're offline. Connect to open files."}
    >
      {pending ? <Spinner aria-hidden /> : <FileIcon aria-hidden className="size-4" />}
      {label ?? name}
      {label ? <span className="sr-only"> {name}</span> : null}
    </Button>
  );
}
