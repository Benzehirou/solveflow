"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileUp, Plus, Download, Trash2, Search, ChevronDown, FileText, ListChecks, Lightbulb, AlertTriangle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, Input, Select, Textarea, type BadgeTone } from "@/components/ui/primitives";
import { useAction, useToast } from "@/components/ui/client";
import { upsertItem, deleteItem, addFinding } from "@/server/actions/workspace";
import { saveStageData } from "@/server/actions/projects";
import { FormDialog, useEditor } from "./form-dialog";
import { fmtDate, cn } from "@/lib/utils";
import type { StageProps, Row } from "./types";

export const RELIABILITY_TONE: Record<string, BadgeTone> = { unverified: "gray", low: "red", medium: "amber", high: "blue", verified: "green" };
export const FINDING_OPTIONS = [
  { value: "confirmed_fact", label: "Confirmed fact" }, { value: "evidence_supported", label: "Evidence-supported" }, { value: "possible_explanation", label: "Possible explanation" },
  { value: "unverified_hypothesis", label: "Unverified hypothesis" }, { value: "missing_information", label: "Missing information" },
];
export const FINDING_TONE: Record<string, BadgeTone> = { confirmed_fact: "green", evidence_supported: "blue", possible_explanation: "purple", unverified_hypothesis: "amber", missing_information: "gray" };
const KINDS = ["manual", "observation", "interview", "survey", "measurement", "document", "spreadsheet", "image"].map((k) => ({ value: k, label: k[0].toUpperCase() + k.slice(1) }));
const REL = ["unverified", "low", "medium", "high", "verified"].map((k) => ({ value: k, label: k[0].toUpperCase() + k.slice(1) }));

export function Stage2({ data, access }: StageProps) {
  const ro = access === "view";
  const router = useRouter();
  const toast = useToast();
  const { exec, pending } = useAction();
  const ed = useEditor<Record<string, unknown>>();
  const [q, setQ] = React.useState("");
  const [uploading, setUploading] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState<string | null>(null);
  const pid = data.project.id;
  const list = data.evidence.filter((e) => !q || `${e.title} ${e.description} ${e.summary ?? ""} ${e.category} ${e.source}`.toLowerCase().includes(q.toLowerCase()));

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      setUploading((u) => [...u, file.name]);
      const fd = new FormData(); fd.set("file", file); fd.set("projectId", pid);
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      setUploading((u) => u.filter((n) => n !== file.name));
      if (!res.ok) toast("error", `${file.name}: ${j.error ?? "upload failed"}`);
      else toast("success", j.note ? `${file.name} uploaded. ${j.note}` : `${file.name} uploaded and analysed`);
    }
    router.refresh();
  }

  const evFields = [
    { name: "title", label: "Title", type: "text" as const, required: true, wide: true },
    { name: "kind", label: "Type", type: "select" as const, options: KINDS },
    { name: "category", label: "Category", type: "text" as const, placeholder: "e.g. Operations, Finance" },
    { name: "source", label: "Source", type: "text" as const, placeholder: "Who or where it came from" },
    { name: "source_date", label: "Date", type: "date" as const },
    { name: "reliability", label: "Reliability", type: "select" as const, options: REL, hint: "How much can this be trusted?" },
    { name: "description", label: "Content / notes", type: "textarea" as const, placeholder: "Observation notes, interview summary, measurements, survey results…" },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Evidence library" description="Every item records its source, date, category, reliability and who added it." action={!ro ? (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => ed.openNew({ title: "", kind: "observation", category: "General", source: "", source_date: new Date().toISOString().slice(0, 10), reliability: "medium", description: "" })}><Plus />Record evidence</Button>
            <label className={cn("inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-primary px-3 text-[13px] font-medium text-white hover:bg-primary-600", uploading.length && "opacity-60")}>
              <FileUp className="size-4" />Upload files<input type="file" multiple className="sr-only" accept=".pdf,.docx,.xlsx,.csv,.txt,.png,.jpg,.jpeg" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </label>
          </div>) : null} />
        <CardBody className="space-y-3">
          {uploading.length ? <p className="rounded-xl bg-primary-50 px-3 py-2 text-[13px] text-primary">Uploading and extracting: {uploading.join(", ")}…</p> : null}
          {data.evidence.length ? <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-ink-3" /><Input className="pl-9" placeholder="Search evidence…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search evidence" /></div> : null}
          {list.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {list.map((e) => {
                const idx = data.evidence.findIndex((x) => x.id === e.id) + 1;
                const isOpen = open === e.id;
                return (
                  <li key={e.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button onClick={() => setOpen(isOpen ? null : e.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={isOpen}>
                        <span className="rounded-md bg-muted px-1.5 text-[11px] font-semibold text-ink-3">E-{idx}</span>
                        <FileText className="size-4 shrink-0 text-ink-3" /><span className="truncate text-sm font-medium">{e.title}</span>
                        <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition", isOpen && "rotate-180")} />
                      </button>
                      <Badge tone="gray">{e.kind}</Badge><Badge tone="gray">{e.category}</Badge>
                      {e.processing_status === "pending" ? <Badge tone="blue">Processing</Badge> : e.processing_status === "failed" ? <Badge tone="red">Extraction failed</Badge> : null}
                      {!ro ? <Select className="h-7 w-32 text-xs" value={e.reliability} aria-label="Reliability" onChange={(ev) => exec(() => upsertItem("data_sources", pid, e.id, { title: e.title, kind: e.kind, source: e.source, source_date: e.source_date, description: e.description, category: e.category, reliability: ev.target.value }), { success: "Reliability updated" })}>{REL.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select>
                        : <Badge tone={RELIABILITY_TONE[e.reliability]}>{e.reliability}</Badge>}
                    </div>
                    <p className="mt-1 pl-9 text-[12px] text-ink-3">{e.source || "No source"} · {fmtDate(e.source_date)} · added by {data.people.find((p) => p.id === e.uploaded_by)?.name ?? "—"}{e.file_name ? ` · ${e.file_name} (${Math.round((e.size_bytes ?? 0) / 1024)} KB)` : ""}</p>
                    {isOpen ? (
                      <div className="mt-3 space-y-2 pl-9 text-[13px] text-ink-2">
                        {e.processing_error ? <p className="flex gap-1.5 rounded-lg bg-warning-50 p-2 text-warning"><AlertTriangle className="size-4 shrink-0" />{e.processing_error}</p> : null}
                        {e.summary ? <div className="whitespace-pre-wrap rounded-lg bg-subtle p-3"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-secondary">AI summary — verify against the source</p>{e.summary}</div> : null}
                        {e.description ? <p className="whitespace-pre-wrap">{e.description}</p> : null}
                        <div className="flex gap-2">
                          {e.file_name ? <a href={`/api/files/${e.id}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Download className="size-3.5" />Download</a> : null}
                          {!ro ? <button onClick={() => ed.openEdit(e.id, { title: e.title, kind: e.kind, category: e.category, source: e.source, source_date: e.source_date ?? "", reliability: e.reliability, description: e.description })} className="inline-flex items-center gap-1 text-ink-3 hover:text-ink"><Pencil className="size-3.5" />Edit</button> : null}
                          {!ro ? <button onClick={() => confirm("Delete this evidence item and its file?") && exec(() => deleteItem("data_sources", pid, e.id), { success: "Deleted" })} className="inline-flex items-center gap-1 text-danger"><Trash2 className="size-3.5" />Delete</button> : null}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState icon={<FileUp />} title={data.evidence.length ? "No matches" : "No evidence yet"} description="Upload documents and spreadsheets, or record observations, interviews, surveys and measurements." />}
        </CardBody>
      </Card>

      <Findings data={data} ro={ro} />
      <Checklist data={data} ro={ro} />

      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit evidence" : "Record evidence"} fields={evFields} initial={ed.initial ?? {}} pending={pending}
        onSubmit={(v) => exec(() => upsertItem("data_sources", pid, ed.id, { ...v, source_date: v.source_date || null }), { success: "Evidence saved", onSuccess: ed.close })} />
    </div>
  );
}

function Findings({ data, ro }: { data: StageProps["data"]; ro: boolean }) {
  const { exec, pending } = useAction();
  const [text, setText] = React.useState("");
  const [status, setStatus] = React.useState("unverified_hypothesis");
  const [links, setLinks] = React.useState<string[]>([]);
  const label = (id: string) => { const i = data.evidence.findIndex((e) => e.id === id); return i >= 0 ? `E-${i + 1}` : null; };
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><Lightbulb className="size-4 text-ink-3" />Findings</span>} description="What the evidence tells you. Label each finding honestly and link the evidence behind it." />
      <CardBody className="space-y-3">
        {data.findings.length ? <ul className="space-y-2">{data.findings.map((f: Row) => (
          <li key={f.id} className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
            <Badge tone={FINDING_TONE[f.status]}>{FINDING_OPTIONS.find((o) => o.value === f.status)?.label}</Badge>
            <span className="flex-1 text-ink-2">{f.statement}{f.evidence_ids?.length ? <span className="ml-1 text-[12px] text-ink-3">({f.evidence_ids.map(label).filter(Boolean).join(", ")})</span> : null}</span>
            {!ro ? <button aria-label="Delete finding" onClick={() => exec(() => deleteItem("data_findings", data.project.id, f.id))}><Trash2 className="size-3.5 text-ink-3" /></button> : null}
          </li>))}</ul> : <p className="text-[13px] text-ink-3">No findings recorded yet.</p>}
        {!ro ? (
          <div className="space-y-2 rounded-xl bg-subtle p-3">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 62% of late orders were dispatched after 4pm (E-2)" className="min-h-[56px] bg-white" aria-label="New finding" />
            <div className="flex flex-wrap items-center gap-2">
              <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-52 text-[13px]" aria-label="Finding status">{FINDING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              {data.evidence.map((e, i) => <button key={e.id} onClick={() => setLinks(links.includes(e.id) ? links.filter((x) => x !== e.id) : [...links, e.id])} className={cn("rounded-full px-2 py-0.5 text-[11.5px]", links.includes(e.id) ? "bg-primary text-white" : "bg-white text-ink-2 ring-1 ring-line")} title={e.title}>E-{i + 1}</button>)}
              <span className="flex-1" />
              <Button size="sm" disabled={!text.trim()} loading={pending} onClick={() => exec(() => addFinding(data.project.id, text, status, links), { success: "Finding added", onSuccess: () => { setText(""); setLinks([]); } })}>Add finding</Button>
            </div>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function Checklist({ data, ro }: { data: StageProps["data"]; ro: boolean }) {
  const { exec } = useAction();
  const sr = data.stages.find((s) => s.stage === 2)?.data ?? {};
  const fromTemplate: string[] = data.template?.content?.data_collection ?? [];
  const [items, setItems] = React.useState<{ id: string; title: string; why?: string; method?: string; done: boolean }[]>(
    sr.checklist ?? fromTemplate.map((t) => ({ id: crypto.randomUUID(), title: t, done: false })));
  const serverKey = JSON.stringify(sr.checklist ?? null);
  const [seenKey, setSeenKey] = React.useState(serverKey);
  if (serverKey !== seenKey) { setSeenKey(serverKey); if (sr.checklist) setItems(sr.checklist); }
  const [newItem, setNewItem] = React.useState("");
  const save = (next: typeof items) => { setItems(next); exec(() => saveStageData(data.project.id, 2, { checklist: next }), { refresh: false }); };
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><ListChecks className="size-4 text-ink-3" />Data collection checklist</span>} description="What you still need to collect. Ask the AI for suggestions or questionnaires." />
      <CardBody className="space-y-2">
        {items.length ? items.map((it) => (
          <label key={it.id} className="flex items-start gap-3 rounded-xl p-2 hover:bg-subtle">
            <input type="checkbox" checked={it.done} disabled={ro} onChange={() => save(items.map((x) => x.id === it.id ? { ...x, done: !x.done } : x))} className="mt-1" />
            <span className="flex-1 text-sm"><span className={it.done ? "text-ink-3 line-through" : "text-ink"}>{it.title}</span>{it.why || it.method ? <span className="block text-[12px] text-ink-3">{[it.why, it.method].filter(Boolean).join(" — ")}</span> : null}</span>
            {!ro ? <button type="button" aria-label="Remove item" onClick={(e) => { e.preventDefault(); save(items.filter((x) => x.id !== it.id)); }}><Trash2 className="size-3.5 text-ink-3" /></button> : null}
          </label>
        )) : <p className="text-[13px] text-ink-3">Nothing on the checklist.</p>}
        {!ro ? <form onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) { save([...items, { id: crypto.randomUUID(), title: newItem.trim(), done: false }]); setNewItem(""); } }} className="flex gap-2 pt-1">
          <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Add an item to collect…" aria-label="New checklist item" /><Button type="submit" size="md" variant="secondary">Add</Button>
        </form> : null}
      </CardBody>
    </Card>
  );
}
