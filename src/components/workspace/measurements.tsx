"use client";
import * as React from "react";
import { Plus, Trash2, LineChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, Select } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { upsertItem, deleteItem } from "@/server/actions/workspace";
import { BeforeAfterChart, KpiTrendChart } from "@/components/charts";
import { FormDialog, useEditor } from "./form-dialog";
import { fmtDate, today } from "@/lib/utils";
import type { WorkspaceData, Access, Row } from "./types";

/** Same rule as reports (kpiComparison): before = latest "before" measurement, else baseline; after = latest "after" measurement. */
export function beforeAfter(kpi: Row, ms: Row[]) {
  const mine = ms.filter((m) => m.kpi_id === kpi.id).sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const lastBefore = mine.filter((m) => m.phase === "before").at(-1);
  const before = lastBefore ? Number(lastBefore.value) : kpi.baseline != null ? Number(kpi.baseline) : null;
  const lastAfter = mine.filter((m) => m.phase === "after").at(-1);
  const after = lastAfter ? Number(lastAfter.value) : null;
  const target = kpi.target != null ? Number(kpi.target) : null;
  let met: boolean | null = null;
  if (after != null && target != null) met = kpi.direction === "decrease" ? after <= target : after >= target;
  return { before, after, target, met, points: mine };
}

export function KpiResults({ data, access, title = "KPI results", description = "Measurements recorded against each KPI." }: { data: WorkspaceData; access: Access; title?: string; description?: string }) {
  const ro = access === "view";
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const [focus, setFocus] = React.useState<string>(data.kpis[0]?.id ?? "");
  const kpi = data.kpis.find((k) => k.id === focus);
  if (!data.kpis.length) return <Card><CardBody><EmptyState icon={<LineChart />} title="No KPIs defined" description="Define KPIs with a baseline and target in Stage I or VI before measuring results." /></CardBody></Card>;
  const rows = data.kpis.map((k) => ({ k, ...beforeAfter(k, data.measurements) }));
  const fk = kpi ? beforeAfter(kpi, data.measurements) : null;
  return (
    <Card>
      <CardHeader title={title} description={description} action={!ro ? <Button size="sm" onClick={() => ed.openNew({ kpi_id: focus || data.kpis[0].id, measured_on: today(), value: "", phase: "after", note: "" })}><Plus />Record measurement</Button> : null} />
      <CardBody className="space-y-5">
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[13px]">
          <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">KPI</th><th className="pb-2 font-medium">Before</th><th className="pb-2 font-medium">Target</th><th className="pb-2 font-medium">Latest after</th><th className="pb-2 font-medium">Result</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map(({ k, before, after, target, met }) => (
            <tr key={k.id}><td className="py-2">{k.name}{k.unit ? <span className="text-ink-3"> ({k.unit})</span> : null}</td>
              <td className="tabular-nums">{before ?? "—"}</td><td className="tabular-nums">{target ?? "—"}</td><td className="tabular-nums">{after ?? "—"}</td>
              <td>{met === null ? <Badge tone="gray">{after == null ? "Not measured" : "No target"}</Badge> : met ? <Badge tone="green">Target met</Badge> : <Badge tone="amber">Below target</Badge>}</td></tr>))}</tbody>
        </table></div>
        <BeforeAfterChart items={rows.map((r) => ({ name: r.k.name.slice(0, 24), before: r.before, after: r.after, target: r.target }))} />
        <div>
          <div className="mb-2 flex items-center gap-2"><span className="text-[13px] font-medium">Trend for</span>
            <Select className="h-8 w-64" value={focus} onChange={(e) => setFocus(e.target.value)} aria-label="KPI">{data.kpis.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></div>
          {fk && fk.points.length ? <>
            <KpiTrendChart points={fk.points.map((m) => ({ date: m.measured_on, value: Number(m.value), phase: m.phase }))} target={kpi?.target} baseline={kpi?.baseline} unit={kpi?.unit} />
            <ul className="mt-3 divide-y divide-line text-[12.5px]">{fk.points.slice().reverse().map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-1.5"><span className="w-24 text-ink-3">{fmtDate(m.measured_on)}</span><Badge tone={m.phase === "after" ? "green" : m.phase === "during" ? "blue" : "gray"}>{m.phase}</Badge>
                <span className="font-medium tabular-nums">{m.value}</span><span className="flex-1 truncate text-ink-3">{m.note}</span>
                {!ro ? <button aria-label="Delete measurement" onClick={() => confirm("Delete this measurement?") && exec(() => deleteItem("kpi_measurements", data.project.id, m.id))}><Trash2 className="size-3.5 text-ink-3" /></button> : null}</li>))}</ul>
          </> : <p className="text-[13px] text-ink-3">No measurements recorded for this KPI yet.</p>}
        </div>
      </CardBody>
      <FormDialog open={ed.open} onClose={ed.close} title="Record measurement" initial={ed.initial ?? {}} pending={pending}
        fields={[{ name: "kpi_id", label: "KPI", type: "select", options: data.kpis.map((k) => ({ value: k.id, label: k.name })), wide: true },
          { name: "measured_on", label: "Date", type: "date", required: true }, { name: "value", label: "Value", type: "number", required: true },
          { name: "phase", label: "Phase", type: "select", options: [{ value: "before", label: "Before implementation" }, { value: "during", label: "During implementation" }, { value: "after", label: "After implementation" }] },
          { name: "note", label: "Note / source", type: "textarea" }]}
        onSubmit={(v) => exec(() => upsertItem("kpi_measurements", data.project.id, null, v), { success: "Measurement saved", onSuccess: ed.close })} />
    </Card>
  );
}
