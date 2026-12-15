"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2, LayoutTemplate } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, CardBody, EmptyState, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Dialog, useAction } from "@/components/ui/client";
import { createTemplate, deleteTemplate } from "@/server/actions/account";
import { DEFAULT_CRITERIA } from "@/lib/decision/matrix";

type T = { id: string; name: string; category: string; description: string; is_system: boolean; owner_id: string | null; organization_id: string | null;
  content: { questions?: string[]; kpis?: string[]; tools?: string[]; data_collection?: string[]; root_cause_categories?: string[] } };
const TOOLS = { five_whys: "Five Whys", fishbone: "Fishbone", pareto: "Pareto", gap: "Gap analysis", swot: "SWOT", process_map: "Process map", trend: "Trend analysis" } as const;
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function TemplateGallery({ templates, userId, orgs }: { templates: T[]; userId: string; orgs: { id: string; name: string; admin: boolean }[] }) {
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("");
  const [view, setView] = React.useState<T | null>(null);
  const [open, setOpen] = React.useState(false);
  const cats = [...new Set(templates.map((t) => t.category))].sort();
  const shown = templates.filter((t) => (!cat || t.category === cat) && (!q || `${t.name} ${t.description}`.toLowerCase().includes(q.toLowerCase())));
  const { exec, pending } = useAction();
  const router = useRouter();
  const [f, setF] = React.useState({ name: "", category: "Custom", description: "", org: "", questions: "", kpis: "", data_collection: "", root_cause_categories: "", tools: ["five_whys", "fishbone", "pareto"] as string[] });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" /><Input className="w-64 pl-9" placeholder="Search templates" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search templates" /></div>
        <Select className="w-48" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</Select>
        <span className="flex-1" /><Button onClick={() => setOpen(true)}><Plus />Custom template</Button>
      </div>
      {shown.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((t) => (
        <Card key={t.id} className="flex flex-col"><CardBody className="flex flex-1 flex-col gap-2">
          <div className="flex items-center gap-2"><Badge tone={t.is_system ? "blue" : "purple"}>{t.is_system ? t.category : "Custom"}</Badge>{t.organization_id ? <Badge>Shared</Badge> : null}</div>
          <p className="font-semibold">{t.name}</p><p className="flex-1 text-[13px] text-ink-2">{t.description}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href={`/app/projects/new?template=${t.id}`} className={buttonVariants({ size: "sm" })}>Use template</Link>
            <Button size="sm" variant="ghost" onClick={() => setView(t)}>Preview</Button>
            {t.owner_id === userId ? <Button size="sm" variant="ghost" aria-label="Delete template" onClick={() => confirm("Delete this template?") && exec(() => deleteTemplate(t.id), { success: "Template deleted" })}><Trash2 /></Button> : null}
          </div>
        </CardBody></Card>))}</div> : <EmptyState icon={<LayoutTemplate />} title="No templates match" description={templates.length ? "Try a different search." : "System templates are installed by the database migrations."} />}
      <Dialog open={!!view} onClose={() => setView(null)} title={view?.name ?? ""} description={view?.description} wide>
        {view ? <div className="grid gap-5 text-[13px] sm:grid-cols-2">
          {([["questions", "Guiding questions"], ["kpis", "Suggested KPIs"], ["data_collection", "Data to collect"], ["root_cause_categories", "Root-cause categories"]] as const).map(([k, l]) => view.content[k]?.length ? <div key={k}><p className="mb-1 font-semibold">{l}</p><ul className="list-disc space-y-0.5 pl-5 text-ink-2">{view.content[k]!.map((x) => <li key={x}>{x}</li>)}</ul></div> : null)}
          {view.content.tools?.length ? <div><p className="mb-1 font-semibold">Recommended tools</p><div className="flex flex-wrap gap-1">{view.content.tools.map((x) => <Badge key={x} tone="purple">{TOOLS[x as keyof typeof TOOLS] ?? x}</Badge>)}</div></div> : null}
        </div> : null}
      </Dialog>
      <Dialog open={open} onClose={() => setOpen(false)} title="Create custom template" description="One item per line." wide>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); exec(() => createTemplate({ name: f.name, description: f.description, category: f.category, organization_id: f.org || null,
          content: { questions: lines(f.questions), kpis: lines(f.kpis), data_collection: lines(f.data_collection), root_cause_categories: lines(f.root_cause_categories), tools: f.tools, criteria: DEFAULT_CRITERIA } }),
          { success: "Template created", onSuccess: () => { setOpen(false); router.refresh(); } }); }}>
          <Field label="Name" htmlFor="tn"><Input id="tn" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Category" htmlFor="tc"><Input id="tc" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          <Field label="Description" htmlFor="td" className="sm:col-span-2"><Textarea id="td" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          {orgs.some((o) => o.admin) ? <Field label="Share with" htmlFor="to" className="sm:col-span-2"><Select id="to" value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })}><option value="">Only me</option>{orgs.filter((o) => o.admin).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field> : null}
          {([["questions", "Guiding questions"], ["kpis", "Suggested KPIs"], ["data_collection", "Data to collect"], ["root_cause_categories", "Root-cause categories"]] as const).map(([k, l]) => (
            <Field key={k} label={l} htmlFor={`t-${k}`}><Textarea id={`t-${k}`} rows={4} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>))}
          <fieldset className="sm:col-span-2"><legend className="mb-1.5 text-[13px] font-medium">Recommended tools</legend><div className="flex flex-wrap gap-3 text-[13px]">{Object.entries(TOOLS).map(([k, l]) => (
            <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={f.tools.includes(k)} onChange={(e) => setF({ ...f, tools: e.target.checked ? [...f.tools, k] : f.tools.filter((x) => x !== k) })} />{l}</label>))}</div></fieldset>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Create template</Button></div>
        </form>
      </Dialog>
    </div>
  );
}
