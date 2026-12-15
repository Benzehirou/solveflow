"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Printer, Sparkles, Link2, Eye, EyeOff, Pencil, Lock, Trash2, Copy, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Select, Textarea } from "@/components/ui/primitives";
import { useAction, useToast } from "@/components/ui/client";
import { ReportView } from "@/components/report-view";
import { saveReportEdits, finalizeReport, draftNarrative, setShareLink, deleteReport } from "@/server/actions/reports";
import type { ReportContent } from "@/lib/reports/types";
import { fmtDate } from "@/lib/utils";

export function ReportEditor({ reportId, content, canEdit, versions, share }: {
  reportId: string; projectId: string; content: ReportContent; canEdit: boolean;
  versions: { version: number; is_final: boolean; created_at: string }[]; share: { token: string | null; expires: string | null; base: string };
}) {
  const { exec, pending } = useAction();
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [days, setDays] = React.useState("30");
  const sections = content.sections;
  const shareUrl = share.token ? `${share.base}/share/${share.token}` : null;
  const expired = share.expires ? new Date(share.expires) < new Date() : false;
  const edit = (id: string, patch: { edited_text?: string | null; hidden?: boolean }) => {
    const sec = sections.find((s) => s.id === id)!;
    return exec(() => saveReportEdits(reportId, [{ id, edited_text: patch.edited_text !== undefined ? patch.edited_text : sec.edited_text ?? null, hidden: patch.hidden ?? !!sec.hidden }]), { success: "Saved as new version", onSuccess: () => setEditing(null) });
  };
  const sectionText = (id: string) => {
    const s = sections.find((x) => x.id === id)!;
    if (s.edited_text) return s.edited_text;
    return s.blocks.map((b) => b.type === "p" || b.type === "missing" ? b.text : b.type === "list" ? b.items.map((i) => `• ${i}`).join("\n") : b.type === "kv" ? b.rows.map(([k, v]) => `${k}: ${v}`).join("\n") : "").filter(Boolean).join("\n\n");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] print:block">
      <div className="min-w-0"><ReportView content={content} /></div>
      <aside className="space-y-4 print:hidden">
        <Card><CardHeader title="Export" /><CardBody className="flex flex-wrap gap-2">
          <a href={`/api/reports/${reportId}/pdf`} className={buttonVariants({ size: "sm" })}><Download />PDF</a>
          <a href={`/api/reports/${reportId}/docx`} className={buttonVariants({ size: "sm", variant: "secondary" })}><Download />Word</a>
          <Button size="sm" variant="ghost" onClick={() => window.print()}><Printer />Print</Button>
        </CardBody></Card>
        {canEdit ? <>
          <Card><CardHeader title="AI narrative" description="Drafts the executive summary and conclusion from recorded data only. You can edit both." /><CardBody>
            <Button size="sm" variant="soft" loading={pending} onClick={() => exec(() => draftNarrative(reportId), { success: "Narrative drafted" })}><Sparkles />Draft with AI</Button></CardBody></Card>
          <Card><CardHeader title="Sections" description="Edit text or hide sections. Each change is saved as a new version." /><CardBody className="space-y-1.5">
            {sections.map((s) => (
              <div key={s.id} className="rounded-lg border border-line p-2 text-[12.5px]">
                <div className="flex items-center gap-1.5"><span className={s.hidden ? "flex-1 text-ink-3 line-through" : "flex-1"}>{s.title}</span>
                  {s.edited_text ? <Badge tone="blue">edited</Badge> : null}{s.blocks.some((b) => b.type === "missing") ? <Badge tone="amber">gaps</Badge> : null}
                  <button aria-label={`Edit ${s.title}`} onClick={() => { setEditing(s.id); setDraft(sectionText(s.id)); }}><Pencil className="size-3.5 text-ink-3" /></button>
                  <button aria-label={s.hidden ? `Show ${s.title}` : `Hide ${s.title}`} onClick={() => edit(s.id, { hidden: !s.hidden })}>{s.hidden ? <Eye className="size-3.5 text-ink-3" /> : <EyeOff className="size-3.5 text-ink-3" />}</button></div>
                {editing === s.id ? <div className="mt-2 space-y-2"><Textarea rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <div className="flex flex-wrap gap-1.5"><Button size="sm" loading={pending} onClick={() => edit(s.id, { edited_text: draft })}>Save</Button>
                    {s.edited_text ? <Button size="sm" variant="ghost" onClick={() => edit(s.id, { edited_text: null })}><RotateCcw />Use live data</Button> : null}
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div></div> : null}
              </div>))}
          </CardBody></Card>
          <Card><CardHeader title="Secure share link" description="Read-only link, no sign-in needed. Anyone with the link can view it until it expires." /><CardBody className="space-y-2 text-[12.5px]">
            {shareUrl ? <>
              <div className="flex items-center gap-1.5"><code className="min-w-0 flex-1 truncate rounded bg-subtle px-2 py-1">{shareUrl}</code>
                <button aria-label="Copy link" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => toast("success", "Link copied"))}><Copy className="size-3.5" /></button></div>
              <p className={expired ? "text-danger" : "text-ink-3"}>{expired ? "Expired" : "Expires"} {fmtDate(share.expires)}</p>
              <Button size="sm" variant="ghost" onClick={() => exec(() => setShareLink(reportId, false), { success: "Link disabled" })}>Disable link</Button>
            </> : null}
            <div className="flex gap-2"><Select className="h-8" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Expiry">{[7, 30, 90].map((d) => <option key={d} value={d}>{d} days</option>)}</Select>
              <Button size="sm" variant="secondary" loading={pending} onClick={() => exec(() => setShareLink(reportId, true, Number(days)), { success: "Share link created" })}><Link2 />{shareUrl ? "Regenerate" : "Create link"}</Button></div>
          </CardBody></Card>
          <Card><CardHeader title="Versions" /><CardBody className="space-y-2 text-[12.5px]">
            <ul className="max-h-40 space-y-1 overflow-y-auto">{versions.map((v) => <li key={v.version} className="flex justify-between"><span>v{v.version}{v.is_final ? " · final" : ""}</span><span className="text-ink-3">{fmtDate(v.created_at)}</span></li>)}</ul>
            <Button size="sm" variant="secondary" loading={pending} onClick={() => confirm("Save a final, frozen version of this report?") && exec(() => finalizeReport(reportId), { success: "Final version saved" })}><Lock />Save final version</Button>
            <Button size="sm" variant="danger" onClick={() => confirm("Delete this report and all versions?") && exec(() => deleteReport(reportId), { success: "Report deleted", refresh: false, onSuccess: () => router.push("/app/reports") })}><Trash2 />Delete report</Button>
          </CardBody></Card>
        </> : null}
      </aside>
    </div>
  );
}
