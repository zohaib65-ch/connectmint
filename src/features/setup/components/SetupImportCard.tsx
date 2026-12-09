"use client";

import { CheckCircle2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { ImportJob } from "@/lib/api/domains/admin/types";
import { makeUploader } from "@/lib/uploads/upload";
import { adminAction } from "@/features/admin/actions";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Inline CSV import for the setup Invite step: upload, check and import without leaving the wizard. */
export function SetupImportCard({ campId }: { campId: string }) {
  const router = useRouter();
  const online = useOnline();
  const [uploader] = useState(() => makeUploader(campId, "resident_import"));
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [phase, setPhase] = useState<"idle" | "checking" | "importing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ImportJob["result"] | null>(null);
  const file = files.find((f) => f.status === "done");

  const poll = async (id: string, until: ImportJob["status"][]) => {
    for (let i = 0; i < 40; i++) {
      const r = await adminAction("residentImport", campId, id);
      if (!r.ok) return null;
      if (until.includes(r.data.status)) return r.data;
      await wait(1000);
    }
    return null;
  };

  const run = async () => {
    if (!file?.uploadId) return;
    setError(null);
    setDone(null);
    setPhase("checking");
    try {
      const started = await adminAction("startResidentImport", campId, { uploadId: file.uploadId, fileName: file.name, mode: "add_only" });
      if (!started.ok) throw new Error("We couldn't read that file. Try again.");
      const checked = await poll(started.data.id, ["ready", "failed", "expired", "cancelled"]);
      if (!checked || checked.status !== "ready") throw new Error("Check it's a CSV with the template's columns, then upload it again.");
      setPhase("importing");
      const committed = await adminAction("commitResidentImport", campId, checked.id, { skipErrors: true, sendInvites: false }, checked.version);
      if (!committed.ok) throw new Error("We couldn't import the file. Try again.");
      const final = await poll(checked.id, ["committed", "failed"]);
      if (!final || final.status !== "committed") throw new Error("We couldn't import the file. Try again.");
      setDone(final.result ?? null);
      setFiles([]);
      toast.add({ title: "Residents imported", type: "success" });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setPhase("idle");
    }
  };

  const busy = phase !== "idle";
  return (
    <div className="space-y-4 rounded-card border p-4 md:p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Import a list (recommended)</h2>
        <p className="text-sm text-muted-foreground">
          Upload a CSV of households and adults. We&apos;ll create the houses and prepare an invitation for each adult. One row per adult: house,
          first name, last name, email, phone.{" "}
          <a className="font-medium text-primary underline" href="/mock/admin/residents-template.csv" download>
            Download the template
          </a>
          .
        </p>
      </div>
      {done ? (
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertTitle>Import complete</AlertTitle>
          <AlertDescription className="text-foreground">
            {done.households} houses and {done.residents} residents added{done.skipped ? `, ${done.skipped} rows skipped` : ""}. Their invitations wait until you publish.
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">{error}</AlertDescription>
        </Alert>
      ) : null}
      <FileDropzone
        accept={[".csv", "text/csv"]}
        maxSizeBytes={5 * 1024 * 1024}
        maxFiles={1}
        value={files}
        onChange={setFiles}
        uploader={uploader}
        label="Choose a CSV file"
        description="CSV, up to 5 MB."
      />
      <div className="flex justify-end">
        <Button type="button" className="min-h-11" onClick={() => void run()} disabled={!online || busy || !file} aria-busy={busy}>
          {busy ? <Spinner aria-hidden /> : null}
          {phase === "checking" ? "Checking file…" : phase === "importing" ? "Importing…" : "Import residents"}
        </Button>
      </div>
    </div>
  );
}
