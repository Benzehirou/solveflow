"use client";
import { Plus, Pencil, Trash2, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { upsertItem, deleteItem } from "@/server/actions/workspace";
import { FormDialog, useEditor } from "./form-dialog";
import type { WorkspaceData, Access } from "./types";

export function KpiList({ data, access, title, description }: { data: WorkspaceData; access: Access; title: string; description: string }) {
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const ro = access === "view";
  const suggestions: string[] = data.template?.content?.kpis ?? [];
  return (
    <Card>
      <CardHeader title={title} description={description} action={!ro ? <Button size="sm" variant="secondary" onClick={() => ed.openNew({ name: "", unit: "", direction: "decrease", baseline: "", target: "" })}><Plus />Add KPI</Button> : null} />
      <CardBody>
        {data.kpis.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">KPI</th><th className="pb-2 font-medium">Direction</th><th className="pb-2 font-medium">Baseline</th><th className="pb-2 font-medium">Target</th><th /></tr></thead>
            <tbody className="divide-y divide-line">{data.kpis.map((k) => (
              <tr key={k.id}><td className="py-2.5 font-medium">{k.name} <span className="font-normal text-ink-3">{k.unit}</span></td><td>{k.direction === "increase" ? "↑ Higher is better" : "↓ Lower is better"}</td><td className="tabular-nums">{k.baseline ?? <span className="text-warning">not set</span>}</td><td className="tabular-nums">{k.target ?? <span className="text-warning">not set</span>}</td>
                <td className="text-right">{!ro ? <><button className="rounded p-1.5 hover:bg-muted" aria-label="Edit KPI" onClick={() => ed.openEdit(k.id, { name: k.name, unit: k.unit, direction: k.direction, baseline: k.baseline ?? "", target: k.target ?? "" })}><Pencil className="size-3.5" /></button>
                  <button className="rounded p-1.5 hover:bg-muted" aria-label="Delete KPI" onClick={() => confirm("Delete this KPI and its measurements?") && exec(() => deleteItem("kpis", data.project.id, k.id))}><Trash2 className="size-3.5" /></button></> : null}</td></tr>
            ))}</tbody></table></div>
        ) : <EmptyState icon={<Gauge />} title="No KPIs yet" description={suggestions.length ? `Template suggestions: ${suggestions.join(", ")}` : "Add at least one measurable indicator, or ask the AI to recommend some."} />}
      </CardBody>
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit KPI" : "Add KPI"} initial={ed.initial ?? {}} pending={pending}
        fields={[{ name: "name", label: "Name", type: "text", required: true, wide: true }, { name: "unit", label: "Unit", type: "text", placeholder: "%, hours, AED…" },
          { name: "direction", label: "Better when", type: "select", options: [{ value: "decrease", label: "Lower" }, { value: "increase", label: "Higher" }] },
          { name: "baseline", label: "Baseline (current)", type: "number", hint: "Leave empty if not yet measured" }, { name: "target", label: "Target", type: "number" }]}
        onSubmit={(v) => exec(() => upsertItem("kpis", data.project.id, ed.id, { ...v, baseline: v.baseline === "" ? null : v.baseline, target: v.target === "" ? null : v.target }), { success: "KPI saved", onSuccess: ed.close })} />
    </Card>
  );
}
