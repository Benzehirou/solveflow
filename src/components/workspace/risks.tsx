"use client";
import { Plus, Pencil, Trash2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { upsertItem, deleteItem } from "@/server/actions/workspace";
import { RiskMatrix } from "@/components/charts";
import { FormDialog, useEditor } from "./form-dialog";
import type { WorkspaceData, Access } from "./types";

export function RiskRegister({ data, access }: { data: WorkspaceData; access: Access }) {
  const ro = access === "view";
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const opts = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));
  return (
    <Card>
      <CardHeader title="Risk register" description="Likelihood × impact, with mitigation and contingency plans." action={!ro ? <Button size="sm" variant="secondary" onClick={() => ed.openNew({ title: "", description: "", likelihood: "3", impact: "3", mitigation: "", contingency: "", status: "open", owner_id: "" })}><Plus />Add risk</Button> : null} />
      <CardBody>
        {data.risks.length ? (
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <ul className="space-y-2">{data.risks.map((r) => { const s = r.likelihood * r.impact; return (
              <li key={r.id} className="rounded-xl border border-line p-3 text-[13px]">
                <div className="flex items-center gap-2"><span className="font-medium">{r.title}</span><Badge tone={s >= 15 ? "red" : s >= 8 ? "amber" : "green"}>Score {s}</Badge><Badge tone="gray">{r.status}</Badge><span className="flex-1" />
                  {!ro ? <><button aria-label="Edit risk" onClick={() => ed.openEdit(r.id, { ...r, likelihood: String(r.likelihood), impact: String(r.impact), owner_id: r.owner_id ?? "" })}><Pencil className="size-3.5 text-ink-3" /></button>
                  <button aria-label="Delete risk" onClick={() => confirm("Delete this risk?") && exec(() => deleteItem("risks", data.project.id, r.id))}><Trash2 className="size-3.5 text-ink-3" /></button></> : null}</div>
                {r.mitigation ? <p className="mt-1 text-ink-2"><b className="font-medium">Mitigation:</b> {r.mitigation}</p> : null}
                {r.contingency ? <p className="text-ink-2"><b className="font-medium">Contingency:</b> {r.contingency}</p> : null}
              </li>); })}</ul>
            <RiskMatrix risks={data.risks as { title: string; likelihood: number; impact: number }[]} />
          </div>
        ) : <EmptyState icon={<ShieldAlert />} title="No risks recorded" description="Identify what could go wrong during implementation and how you will respond." />}
      </CardBody>
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit risk" : "Add risk"} initial={ed.initial ?? {}} pending={pending}
        fields={[{ name: "title", label: "Risk", type: "text", required: true, wide: true }, { name: "likelihood", label: "Likelihood (1–5)", type: "select", options: opts }, { name: "impact", label: "Impact (1–5)", type: "select", options: opts },
          { name: "status", label: "Status", type: "select", options: ["open", "mitigated", "occurred", "closed"].map((s) => ({ value: s, label: s })) },
          { name: "owner_id", label: "Owner", type: "select", options: [{ value: "", label: "Unassigned" }, ...data.people.map((p) => ({ value: p.id, label: p.name }))] },
          { name: "description", label: "Description", type: "textarea" }, { name: "mitigation", label: "Mitigation", type: "textarea" }, { name: "contingency", label: "Contingency plan", type: "textarea" }]}
        onSubmit={(v) => exec(() => upsertItem("risks", data.project.id, ed.id, { title: v.title, description: v.description, likelihood: v.likelihood, impact: v.impact, mitigation: v.mitigation, contingency: v.contingency, status: v.status, owner_id: v.owner_id || null }), { success: "Risk saved", onSuccess: ed.close })} />
    </Card>
  );
}
