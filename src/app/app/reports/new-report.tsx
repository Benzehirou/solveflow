"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/primitives";
import { Dialog, useAction } from "@/components/ui/client";
import { createReport } from "@/server/actions/reports";
import { REPORT_FORMATS } from "@/lib/reports/types";

export function NewReport({ projects, defaultProject, defaults }: { projects: { id: string; name: string; code: string }[]; defaultProject?: string; defaults: { company_name: string; author: string } }) {
  const [open, setOpen] = React.useState(!!defaultProject);
  const [f, setF] = React.useState({ project: defaultProject ?? projects[0]?.id ?? "", format: "executive", title: "", company_name: defaults.company_name, author: defaults.author, logo_url: "" });
  const { exec, pending } = useAction();
  const router = useRouter();
  const proj = projects.find((p) => p.id === f.project);
  const title = f.title || (proj ? `${proj.name} — ${REPORT_FORMATS[f.format as keyof typeof REPORT_FORMATS].label}` : "");
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!projects.length}><Plus />New report</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Create report" description="Content is assembled from saved project data. You can edit sections afterwards.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); exec(() => createReport(f.project, f.format, title, { company_name: f.company_name, author: f.author, logo_url: f.logo_url }), { onSuccess: (r) => r && router.push(`/app/reports/${r.id}`) }); }}>
          <Field label="Project" htmlFor="rp" className="sm:col-span-2"><Select id="rp" value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })}>{projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</Select></Field>
          <Field label="Format" htmlFor="rf" className="sm:col-span-2"><Select id="rf" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>{Object.entries(REPORT_FORMATS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
          <Field label="Title" htmlFor="rt" className="sm:col-span-2"><Input id="rt" value={title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Company name" htmlFor="rc"><Input id="rc" value={f.company_name} onChange={(e) => setF({ ...f, company_name: e.target.value })} /></Field>
          <Field label="Prepared by" htmlFor="ra"><Input id="ra" value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></Field>
          <Field label="Logo URL (optional, https)" htmlFor="rl" className="sm:col-span-2"><Input id="rl" type="url" value={f.logo_url} onChange={(e) => setF({ ...f, logo_url: e.target.value })} placeholder="https://…" /></Field>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending} disabled={!f.project}>Create report</Button></div>
        </form>
      </Dialog>
    </>
  );
}
