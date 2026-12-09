"use client";

import { LibraryBigIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AiRetention, AiSource, SourceCandidate } from "@/lib/api/domains/ai/types";
import { makeUploader } from "@/lib/uploads/upload";
import { adminAction } from "../actions";
import { SelectInput, TextInput, useAdminWrite, DateInput } from "./kit";

const kindLabels = { guide_article: "Camp Guide", policy: "Policy", document: "Document", upload: "Upload" } as const;
const ingest = { queued: { s: "pending", l: "Queued" }, processing: { s: "in_progress", l: "Indexing" }, ready: { s: "completed", l: "Ready" }, failed: { s: "rejected", l: "Failed" } } as const;
const audienceLabel = (a: AiSource["audience"]) => (a.type === "camp" ? "Everyone" : a.type === "residents" ? "Residents" : `Roles: ${a.roleKeys?.join(", ")}`);

/** ADM-17: what Connect AI can read, and how long AI data is kept. */
export function AiSourcesScreen({ campId, timeZone, sources, candidates, retention }: { campId: string; timeZone: string; sources: AiSource[]; candidates: SourceCandidate[]; retention: AiRetention }) {
  const router = useRouter();
  const { run, pending, online } = useAdminWrite();
  const [adding, setAdding] = useState(false);
  const [pickId, setPickId] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [title, setTitle] = useState("");
  const [revisionDate, setRevisionDate] = useState(new Date().toISOString().slice(0, 10));
  const [uploader] = useState(() => makeUploader(campId, "document"));
  const [ret, setRet] = useState(retention);
  const indexing = sources.some((s) => s.ingestion.status === "queued" || s.ingestion.status === "processing");

  // Indexing finishes on the server; refresh until every source settles.
  useEffect(() => {
    if (!indexing) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [indexing, router]);

  const add = async () => {
    const upload = files.find((f) => f.status === "done");
    const ok = pickId
      ? await run(() => adminAction("aiAddSource", campId, { origin: { type: "guide_article", id: pickId } }), { success: "Source added. Indexing has started." })
      : upload?.uploadId
        ? await run(() => adminAction("aiAddSource", campId, { uploadId: upload.uploadId!, title: title.trim() || upload.name, revisionDate, audience: { type: "residents" } }), { success: "Document added. Indexing has started." })
        : null;
    if (ok) {
      setAdding(false);
      setPickId("");
      setFiles([]);
      setTitle("");
    }
  };

  const cols: DataColumn<AiSource>[] = [
    { id: "title", header: "Source", cell: (s) => <span className="flex flex-col"><span className="font-medium">{s.title}</span><span className="text-[13px] text-muted-foreground">{kindLabels[s.kind]} · {audienceLabel(s.audience)}</span></span> },
    { id: "rev", header: "Revised", hideOnMobile: true, cell: (s) => <DateText value={s.revisionDate} format="dateLong" timeZone={timeZone} /> },
    { id: "status", header: "Index", cell: (s) => <StatusBadge status={ingest[s.ingestion.status].s} label={ingest[s.ingestion.status].l} size="sm" /> },
    { id: "on", header: "Used by AI", cell: (s) => <Switch aria-label={`Use ${s.title}`} checked={s.published} disabled={!online || pending} onCheckedChange={(v) => run(() => adminAction("aiUpdateSource", campId, s.id, { published: v }, s.version), { success: v ? "Connect AI can use it" : "Connect AI won't use it" })} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (s) => (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={!online || pending} aria-label={`Actions for ${s.title}`} />}>Manage</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => run(() => adminAction("aiReindexSource", campId, s.id), { success: "Reindexing" })}>Reindex</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => run(() => adminAction("aiDeleteSource", campId, s.id), { success: "Source removed" })}>Remove</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <Tabs defaultValue="sources">
      <TabsList>
        <TabsTrigger value="sources">Knowledge sources</TabsTrigger>
        <TabsTrigger value="retention">Retention</TabsTrigger>
      </TabsList>
      <TabsContent value="sources" className="space-y-4 pt-4">
        <Button onClick={() => setAdding(true)} disabled={!online}>
          <PlusIcon aria-hidden />
          Add source
        </Button>
        <DataTable
          caption="Knowledge sources"
          columns={cols}
          rows={sources}
          getRowId={(s) => s.id}
          mobileRow={(s) => (
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-medium">{s.title}</span>
                <StatusBadge status={ingest[s.ingestion.status].s} label={ingest[s.ingestion.status].l} size="sm" className="mt-1" />
                {s.ingestion.error ? <span className="block text-[13px] text-destructive">{s.ingestion.error}</span> : null}
              </span>
              {cols[3]!.cell(s)}
            </div>
          )}
          empty={<EmptyState icon={LibraryBigIcon} title="No sources yet" description="Add Camp Guide articles, policies or documents. Connect AI answers only from what you add here." />}
        />
      </TabsContent>
      <TabsContent value="retention" className="pt-4">
        <SectionCard title="How long AI data is kept">
          <div className="space-y-4">
            <SelectInput id="ret-conv" label="Conversations" value={String(ret.conversationDays)} onChange={(v) => setRet({ ...ret, conversationDays: Number(v) as AiRetention["conversationDays"] })} options={[30, 90, 180, 365].map((d) => ({ value: String(d), label: `${d} days` }))} />
            <SelectInput id="ret-audio" label="Meeting recordings" value={String(ret.meetingAudioDays)} onChange={(v) => setRet({ ...ret, meetingAudioDays: Number(v) as AiRetention["meetingAudioDays"] })} options={[{ value: "0", label: "Delete after transcribing" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" }]} />
            <SelectInput id="ret-tx" label="Transcripts" value={String(ret.transcriptDays)} onChange={(v) => setRet({ ...ret, transcriptDays: Number(v) as AiRetention["transcriptDays"] })} options={[30, 90, 365].map((d) => ({ value: String(d), label: `${d} days` }))} />
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="ret-allow">Allow meeting transcription</Label>
              <Switch id="ret-allow" checked={ret.allowTranscription} onCheckedChange={(v) => setRet({ ...ret, allowTranscription: v })} />
            </div>
            <Button
              disabled={!online || pending}
              onClick={() => run(() => adminAction("aiSaveRetention", campId, { conversationDays: ret.conversationDays, meetingAudioDays: ret.meetingAudioDays, transcriptDays: ret.transcriptDays, allowTranscription: ret.allowTranscription }, retention.version), { success: "Retention saved" })}
            >
              Save retention
            </Button>
          </div>
        </SectionCard>
      </TabsContent>

      <ResponsiveDialog
        open={adding}
        onOpenChange={(o) => !pending && setAdding(o)}
        title="Add a knowledge source"
        description="Pick a Camp Guide article or upload a document. Residents' questions are answered only from published sources they're allowed to read."
        footer={
          <>
            <Button variant="outline" onClick={() => setAdding(false)} disabled={pending}>Cancel</Button>
            <Button onClick={add} disabled={pending || !online || (!pickId && !files.some((f) => f.status === "done"))}>Add source</Button>
          </>
        }
      >
        <div className="space-y-4">
          {candidates.length ? <SelectInput id="src-pick" label="Camp Guide article" value={pickId} onChange={(v) => { setPickId(v); setFiles([]); }} options={candidates.map((c) => ({ value: c.id, label: c.title }))} placeholder="Choose an article" /> : null}
          <p className="text-[13px] text-muted-foreground">Or upload a document:</p>
          <FileDropzone accept={["application/pdf", ".docx", "text/plain"]} maxSizeBytes={20 * 1024 * 1024} maxFiles={1} value={files} onChange={(f) => { setFiles(f); setPickId(""); }} uploader={uploader} label="Document" description="PDF, Word or text, up to 20 MB." />
          {files.length ? (
            <>
              <TextInput id="src-title" label="Title" value={title} onChange={setTitle} />
              <DateInput id="src-date" label="Revision date" value={revisionDate} onChange={setRevisionDate} />
            </>
          ) : null}
        </div>
      </ResponsiveDialog>
    </Tabs>
  );
}

