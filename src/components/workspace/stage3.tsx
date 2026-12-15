"use client";
import * as React from "react";
import { Plus, Trash2, Pencil, Save, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Tabs, useAction } from "@/components/ui/client";
import { saveAnalysis, deleteItem, upsertItem } from "@/server/actions/workspace";
import { ParetoChart, KpiTrendChart } from "@/components/charts";
import { FishboneDiagram, FiveWhysChain, ProcessFlow, type ProcessStep } from "./diagrams";
import { FormDialog, useEditor } from "./form-dialog";
import { FINDING_OPTIONS, FINDING_TONE } from "./stage2";
import type { StageProps, Row, WorkspaceData } from "./types";

const DEFAULT_CATEGORIES = ["People", "Process", "Equipment", "Materials", "Measurement", "Environment"];
const TOOLS = [["causes", "Root causes"], ["five_whys", "Five Whys"], ["fishbone", "Fishbone"], ["pareto", "Pareto"], ["gap", "Gap analysis"], ["trend", "Trends & statistics"], ["process_map", "Process map"], ["swot", "SWOT"]] as const;

export function Stage3({ data, access }: StageProps) {
  const [tool, setTool] = React.useState<string>("causes");
  const ro = access === "view";
  return (
    <div className="space-y-5">
      <Tabs value={tool} onChange={setTool} tabs={TOOLS.map(([id, label]) => ({ id, label, count: id === "causes" ? data.rootCauses.length : id === "trend" ? undefined : data.analyses.filter((a) => a.kind === id).length || undefined }))} />
      {tool === "causes" ? <RootCauses data={data} ro={ro} /> :
        tool === "trend" ? <Trends data={data} /> :
        <AnalysisTool key={tool} kind={tool} data={data} ro={ro} />}
    </div>
  );
}

function blank(kind: string, data: WorkspaceData): Row {
  const pd = data.problem;
  switch (kind) {
    case "five_whys": return { problem: pd.problem_statement || pd.description || "", whys: ["", "", ""], root: "" };
    case "fishbone": return { effect: pd.title || "", categories: ((data.template?.content?.root_cause_categories as string[]) ?? DEFAULT_CATEGORIES).map((n) => ({ name: n, causes: [] })) };
    case "pareto": return { items: [{ label: "", count: null }] };
    case "gap": return { rows: [...data.kpis.map((k) => ({ measure: `${k.name}${k.unit ? ` (${k.unit})` : ""}`, current: k.baseline ?? "", desired: k.target ?? "" })), ...(pd.current_performance || pd.desired_performance ? [{ measure: "Overall performance", current: pd.current_performance, desired: pd.desired_performance }] : [])].concat(data.kpis.length ? [] : [{ measure: "", current: "", desired: "" }]) };
    case "swot": return { strengths: [], weaknesses: [], opportunities: [], threats: [] };
    case "process_map": return { steps: [{ id: crypto.randomUUID(), name: "Start", type: "start", owner: "", duration: "", issue: false }, { id: crypto.randomUUID(), name: "", type: "task", owner: "", duration: "", issue: false }, { id: crypto.randomUUID(), name: "End", type: "end", owner: "", duration: "", issue: false }] };
    default: return {};
  }
}

function AnalysisTool({ kind, data, ro }: { kind: string; data: WorkspaceData; ro: boolean }) {
  const list = data.analyses.filter((a) => a.kind === kind);
  const [selId, setSelId] = React.useState<string | null>(list[0]?.id ?? null);
  const current = list.find((a) => a.id === selId) ?? null;
  const [title, setTitle] = React.useState(current?.title ?? "");
  const [d, setD] = React.useState<Row>(current?.data ?? blank(kind, data));
  const [dirty, setDirty] = React.useState(false);
  const { exec, pending } = useAction();
  const select = (id: string | null) => { const a = list.find((x) => x.id === id) ?? null; setSelId(id); setTitle(a?.title ?? ""); setD(a?.data ?? blank(kind, data)); setDirty(false); };
  const upd = (next: Row) => { setD(next); setDirty(true); };
  const label = TOOLS.find((t) => t[0] === kind)![1];
  const save = () => exec(() => saveAnalysis(data.project.id, current?.id ?? null, kind, title || label, d), { success: `${label} saved`, onSuccess: (r) => { setDirty(false); if (r && !current) setSelId((r as { id: string }).id); } });

  return (
    <Card>
      <CardHeader title={label} description={HELP[kind]} action={
        <div className="flex items-center gap-2">
          {list.length ? <Select className="h-8 w-48 text-[13px]" value={selId ?? ""} onChange={(e) => select(e.target.value || null)} aria-label="Choose analysis">{list.map((a) => <option key={a.id} value={a.id}>{a.title || label}</option>)}<option value="">+ New {label.toLowerCase()}</option></Select> : null}
          {!ro ? <Button size="sm" onClick={save} loading={pending} disabled={!dirty && !!current}><Save />Save</Button> : null}
        </div>} />
      <CardBody className="space-y-5">
        {!ro ? <Field label="Title"><Input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} placeholder={label} /></Field> : null}
        {kind === "five_whys" ? <FiveWhysEditor d={d} upd={upd} ro={ro} /> : null}
        {kind === "fishbone" ? <FishboneEditor d={d} upd={upd} ro={ro} /> : null}
        {kind === "pareto" ? <ParetoEditor d={d} upd={upd} ro={ro} /> : null}
        {kind === "gap" ? <GapEditor d={d} upd={upd} ro={ro} /> : null}
        {kind === "swot" ? <SwotEditor d={d} upd={upd} ro={ro} /> : null}
        {kind === "process_map" ? <ProcessEditor d={d} upd={upd} ro={ro} /> : null}
        {current && !ro ? <div className="flex justify-end"><button className="text-[13px] text-danger" onClick={() => confirm("Delete this analysis?") && exec(() => deleteItem("analyses", data.project.id, current.id), { onSuccess: () => select(null) })}>Delete analysis</button></div> : null}
      </CardBody>
    </Card>
  );
}

const HELP: Record<string, string> = {
  five_whys: "Ask “why?” repeatedly until you reach a cause you can act on. Each answer should be supported by evidence.",
  fishbone: "Brainstorm potential causes by category. These are candidates to investigate, not conclusions.",
  pareto: "Enter real counts per category. The chart shows which few categories cause most of the problem.",
  gap: "Compare current and desired performance for each measure.",
  swot: "Strengths, weaknesses, opportunities and threats relevant to this problem.",
  process_map: "Map the process steps and flag where the problem appears.",
};

function ListEditor({ items, onChange, ro, placeholder }: { items: string[]; onChange: (v: string[]) => void; ro: boolean; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      {items.map((it, i) => <div key={i} className="flex gap-1.5"><Input className="h-8 text-[13px]" value={it} disabled={ro} onChange={(e) => onChange(items.map((x, j) => j === i ? e.target.value : x))} placeholder={placeholder} />{!ro ? <button onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-3.5 text-ink-3" /></button> : null}</div>)}
      {!ro ? <button onClick={() => onChange([...items, ""])} className="text-[12.5px] font-medium text-primary">+ Add</button> : null}
    </div>
  );
}

function FiveWhysEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <Field label="Problem"><Textarea value={d.problem ?? ""} disabled={ro} onChange={(e) => upd({ ...d, problem: e.target.value })} rows={2} /></Field>
        {(d.whys as string[]).map((w, i) => (
          <Field key={i} label={`Why ${i + 1}?`}><div className="flex gap-1.5"><Input value={w} disabled={ro} onChange={(e) => upd({ ...d, whys: d.whys.map((x: string, j: number) => j === i ? e.target.value : x) })} />
            {!ro && d.whys.length > 1 ? <button onClick={() => upd({ ...d, whys: d.whys.filter((_: string, j: number) => j !== i) })} aria-label="Remove why"><Trash2 className="size-4 text-ink-3" /></button> : null}</div></Field>
        ))}
        {!ro && d.whys.length < 7 ? <Button size="sm" variant="ghost" onClick={() => upd({ ...d, whys: [...d.whys, ""] })}><Plus />Ask why again</Button> : null}
        <Field label="Candidate root cause"><Input value={d.root ?? ""} disabled={ro} onChange={(e) => upd({ ...d, root: e.target.value })} /></Field>
      </div>
      <FiveWhysChain problem={d.problem} whys={d.whys} root={d.root} />
    </div>
  );
}

function FishboneEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  const cats = d.categories as { name: string; causes: string[] }[];
  return (
    <div className="space-y-5">
      <Field label="Effect (problem)"><Input value={d.effect ?? ""} disabled={ro} onChange={(e) => upd({ ...d, effect: e.target.value })} /></Field>
      <div className="overflow-x-auto rounded-xl border border-line bg-white p-3"><div className="min-w-[640px]"><FishboneDiagram effect={d.effect} categories={cats.map((c) => ({ ...c, causes: c.causes.filter(Boolean) }))} /></div></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cats.map((c, i) => (
          <div key={i} className="rounded-xl border border-line p-3">
            <div className="mb-2 flex gap-1.5"><Input className="h-8 font-medium" value={c.name} disabled={ro} onChange={(e) => upd({ ...d, categories: cats.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} aria-label="Category name" />
              {!ro ? <button onClick={() => upd({ ...d, categories: cats.filter((_, j) => j !== i) })} aria-label="Remove category"><Trash2 className="size-3.5 text-ink-3" /></button> : null}</div>
            <ListEditor items={c.causes} ro={ro} placeholder="Potential cause" onChange={(causes) => upd({ ...d, categories: cats.map((x, j) => j === i ? { ...x, causes } : x) })} />
          </div>
        ))}
      </div>
      {!ro && cats.length < 8 ? <Button size="sm" variant="ghost" onClick={() => upd({ ...d, categories: [...cats, { name: "New category", causes: [] }] })}><Plus />Add category</Button> : null}
    </div>
  );
}

function ParetoEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  const items = d.items as { label: string; count: number | null }[];
  const valid = items.filter((i) => i.label && typeof i.count === "number" && i.count > 0) as { label: string; count: number }[];
  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <div className="space-y-1.5">
        <div className="grid grid-cols-[1fr_80px_20px] gap-1.5 text-[12px] font-medium text-ink-3"><span>Category</span><span>Count</span></div>
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_20px] items-center gap-1.5">
            <Input className="h-8 text-[13px]" value={it.label} disabled={ro} onChange={(e) => upd({ items: items.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} aria-label="Category" />
            <Input className="h-8 text-[13px]" type="number" min={0} value={it.count ?? ""} disabled={ro} onChange={(e) => upd({ items: items.map((x, j) => j === i ? { ...x, count: e.target.value === "" ? null : Number(e.target.value) } : x) })} aria-label="Count" />
            {!ro ? <button onClick={() => upd({ items: items.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 className="size-3.5 text-ink-3" /></button> : null}
          </div>
        ))}
        {!ro ? <button onClick={() => upd({ items: [...items, { label: "", count: null }] })} className="text-[12.5px] font-medium text-primary">+ Add category</button> : null}
        {items.some((i) => i.label && i.count === null) ? <p className="pt-2 text-[12px] text-warning">Categories without counts are excluded. Enter real counts from your data.</p> : null}
      </div>
      {valid.length ? <div><ParetoChart items={valid} /><ParetoInsight items={valid} /></div> : <EmptyState title="Enter counts to build the chart" description="Use real counts from your evidence (e.g. complaints by type)." />}
    </div>
  );
}
function ParetoInsight({ items }: { items: { label: string; count: number }[] }) {
  const sorted = [...items].sort((a, b) => b.count - a.count);
  const total = sorted.reduce((a, b) => a + b.count, 0);
  let cum = 0; const vital: string[] = [];
  for (const i of sorted) { if (cum / total >= 0.8) break; cum += i.count; vital.push(i.label); }
  return <p className="mt-2 text-[13px] text-ink-2"><b>{vital.length}</b> of {sorted.length} categories ({vital.join(", ")}) account for <b>{Math.round((cum / total) * 100)}%</b> of {total} occurrences.</p>;
}

function GapEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  const rows = d.rows as { measure: string; current: string; desired: string }[];
  const gap = (r: { current: string; desired: string }) => { const c = Number(r.current), t = Number(r.desired); return r.current !== "" && r.desired !== "" && Number.isFinite(c) && Number.isFinite(t) ? (t - c).toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"; };
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Measure</th><th className="pb-2 font-medium">Current</th><th className="pb-2 font-medium">Desired</th><th className="pb-2 font-medium">Gap</th><th /></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>
            {(["measure", "current", "desired"] as const).map((k) => <td key={k} className="py-1 pr-2"><Input className="h-8 text-[13px]" value={r[k] ?? ""} disabled={ro} onChange={(e) => upd({ rows: rows.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x) })} aria-label={k} /></td>)}
            <td className="tabular-nums">{gap(r)}</td>
            <td>{!ro ? <button onClick={() => upd({ rows: rows.filter((_, j) => j !== i) })} aria-label="Remove row"><Trash2 className="size-3.5 text-ink-3" /></button> : null}</td>
          </tr>))}</tbody>
      </table>
      {!ro ? <button onClick={() => upd({ rows: [...rows, { measure: "", current: "", desired: "" }] })} className="mt-2 text-[12.5px] font-medium text-primary">+ Add measure</button> : null}
    </div>
  );
}

function SwotEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  const Q = [["strengths", "Strengths", "bg-success-50"], ["weaknesses", "Weaknesses", "bg-danger-50"], ["opportunities", "Opportunities", "bg-primary-50"], ["threats", "Threats", "bg-warning-50"]] as const;
  return <div className="grid gap-3 sm:grid-cols-2">{Q.map(([k, l, bg]) => <div key={k} className={`rounded-xl p-3 ${bg}`}><p className="mb-2 text-sm font-semibold">{l}</p><ListEditor items={d[k] ?? []} ro={ro} placeholder={l.slice(0, -1)} onChange={(v) => upd({ ...d, [k]: v })} /></div>)}</div>;
}

function ProcessEditor({ d, upd, ro }: { d: Row; upd: (r: Row) => void; ro: boolean }) {
  const steps = d.steps as ProcessStep[];
  const set = (i: number, patch: Partial<ProcessStep>) => upd({ steps: steps.map((s, j) => j === i ? { ...s, ...patch } : s) });
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-xl border border-line bg-subtle p-5"><ProcessFlow steps={steps} /></div>
      <div className="space-y-1.5">
        {steps.map((s, i) => (
          <div key={s.id} className="grid grid-cols-2 items-center gap-1.5 sm:grid-cols-[1fr_120px_140px_100px_auto_auto]">
            <Input className="h-8 text-[13px]" value={s.name} disabled={ro} onChange={(e) => set(i, { name: e.target.value })} placeholder="Step name" aria-label="Step name" />
            <Select className="h-8 text-[13px]" value={s.type} disabled={ro} onChange={(e) => set(i, { type: e.target.value as ProcessStep["type"] })} aria-label="Step type"><option value="start">Start</option><option value="task">Task</option><option value="decision">Decision</option><option value="end">End</option></Select>
            <Input className="h-8 text-[13px]" value={s.owner} disabled={ro} onChange={(e) => set(i, { owner: e.target.value })} placeholder="Owner" aria-label="Owner" />
            <Input className="h-8 text-[13px]" value={s.duration} disabled={ro} onChange={(e) => set(i, { duration: e.target.value })} placeholder="Time" aria-label="Duration" />
            <label className="flex items-center gap-1 text-[12px]"><input type="checkbox" checked={s.issue} disabled={ro} onChange={(e) => set(i, { issue: e.target.checked })} />Problem</label>
            {!ro ? <div className="flex gap-1"><button onClick={() => i > 0 && upd({ steps: steps.map((x, j) => j === i - 1 ? steps[i] : j === i ? steps[i - 1] : x) })} aria-label="Move up" className="text-ink-3">↑</button><button onClick={() => upd({ steps: steps.filter((_, j) => j !== i) })} aria-label="Remove step"><Trash2 className="size-3.5 text-ink-3" /></button></div> : null}
          </div>
        ))}
        {!ro ? <button onClick={() => upd({ steps: [...steps.slice(0, -1), { id: crypto.randomUUID(), name: "", type: "task", owner: "", duration: "", issue: false }, ...steps.slice(-1)] })} className="text-[12.5px] font-medium text-primary">+ Add step</button> : null}
      </div>
    </div>
  );
}

function Trends({ data }: { data: WorkspaceData }) {
  const [kpiId, setKpiId] = React.useState<string>(data.kpis[0]?.id ?? "");
  const k = data.kpis.find((x) => x.id === kpiId);
  const pts = data.measurements.filter((m) => m.kpi_id === kpiId).map((m) => ({ date: m.measured_on, value: Number(m.value), phase: m.phase }));
  const vals = pts.map((p) => p.value);
  const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1)) : 0;
  const change = vals.length > 1 ? ((vals.at(-1)! - vals[0]) / Math.abs(vals[0] || 1)) * 100 : null;
  return (
    <Card>
      <CardHeader title="Trends & statistics" description="Charts and descriptive statistics from KPI measurements recorded in this project." action={data.kpis.length ? <Select className="h-8 w-56 text-[13px]" value={kpiId} onChange={(e) => setKpiId(e.target.value)} aria-label="KPI">{data.kpis.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select> : null} />
      <CardBody>
        {pts.length ? (<>
          <KpiTrendChart points={pts} target={k?.target} baseline={k?.baseline} unit={k?.unit} />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
            {[["Measurements", vals.length], ["Mean", mean.toFixed(2)], ["Std. deviation", sd.toFixed(2)], ["Min / Max", `${Math.min(...vals)} / ${Math.max(...vals)}`], ["Change first→last", change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl bg-subtle p-3"><dt className="text-[11.5px] text-ink-3">{l}</dt><dd className="mt-0.5 font-semibold tabular-nums">{v}</dd></div>))}
          </dl>
          {vals.length < 5 ? <p className="mt-3 text-[12px] text-warning">Fewer than 5 data points — treat trends with caution.</p> : null}
        </>) : <EmptyState title="No measurements to chart" description="Define KPIs and record measurements (baseline readings now, results in Stage VII)." />}
      </CardBody>
    </Card>
  );
}

function RootCauses({ data, ro }: { data: WorkspaceData; ro: boolean }) {
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const cats = (data.template?.content?.root_cause_categories as string[]) ?? DEFAULT_CATEGORIES;
  const label = (id: string) => { const i = data.evidence.findIndex((e) => e.id === id); return i >= 0 ? `E-${i + 1}` : null; };
  return (
    <Card>
      <CardHeader title="Root causes" description="Every cause has a validation status and the evidence behind it. Hypotheses stay hypotheses until tested." action={!ro ? <Button size="sm" onClick={() => ed.openNew({ title: "", description: "", category: cats[0], status: "unverified_hypothesis", evidence_ids: [], validation_notes: "" })}><Plus />Add root cause</Button> : null} />
      <CardBody>
        {data.rootCauses.length ? (
          <ul className="space-y-2">{data.rootCauses.map((r) => (
            <li key={r.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{r.title}</span><Badge tone={FINDING_TONE[r.status]}>{FINDING_OPTIONS.find((o) => o.value === r.status)?.label}</Badge><Badge tone="gray">{r.category}</Badge>
                <span className="flex-1" />{!ro ? <><button aria-label="Edit" onClick={() => ed.openEdit(r.id, { title: r.title, description: r.description, category: r.category, status: r.status, evidence_ids: r.evidence_ids ?? [], validation_notes: r.validation_notes })}><Pencil className="size-3.5 text-ink-3" /></button>
                  <button aria-label="Delete" onClick={() => confirm("Delete this root cause?") && exec(() => deleteItem("root_causes", data.project.id, r.id))}><Trash2 className="size-3.5 text-ink-3" /></button></> : null}</div>
              {r.description ? <p className="mt-1 text-sm text-ink-2">{r.description}</p> : null}
              <p className="mt-1.5 text-[12px] text-ink-3">Evidence: {(r.evidence_ids ?? []).map(label).filter(Boolean).join(", ") || <span className="text-warning">none linked</span>}{r.validation_notes ? ` · ${r.validation_notes}` : ""}</p>
            </li>))}</ul>
        ) : <EmptyState icon={<GitBranch />} title="No root causes yet" description="Use the Five Whys or fishbone tools, or ask the AI to propose candidates from your evidence." />}
      </CardBody>
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit root cause" : "Add root cause"} initial={ed.initial ?? {}} pending={pending}
        fields={[{ name: "title", label: "Root cause", type: "text", required: true, wide: true }, { name: "category", label: "Category", type: "select", options: cats.map((c) => ({ value: c, label: c })) },
          { name: "status", label: "Validation status", type: "select", options: FINDING_OPTIONS, hint: "Only mark as confirmed when tests or data prove it." },
          { name: "description", label: "Explanation", type: "textarea" }, { name: "evidence_ids", label: "Supporting evidence", type: "multi", options: data.evidence.map((e, i) => ({ value: e.id, label: `E-${i + 1} ${e.title}` })) },
          { name: "validation_notes", label: "Validation notes / test", type: "textarea" }]}
        onSubmit={(v) => exec(() => upsertItem("root_causes", data.project.id, ed.id, v), { success: "Root cause saved", onSuccess: ed.close })} />
    </Card>
  );
}
