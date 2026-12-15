"use client";
import * as React from "react";
import { Plus, Star, XCircle, Pencil, Trash2, Combine, Sparkles, Undo2, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Input } from "@/components/ui/primitives";
import { Dialog, Tabs, useAction } from "@/components/ui/client";
import { upsertItem, deleteItem, setSolutionStatus, combineSolutions } from "@/server/actions/workspace";
import { FormDialog, useEditor, type FieldSpec } from "./form-dialog";
import type { StageProps, Row } from "./types";
import { cn } from "@/lib/utils";

const CATEGORIES = ["Quick win", "Low-cost improvement", "Long-term improvement", "Operational improvement", "Technology solution", "Automation solution", "Employee training", "Process redesign", "Management improvement", "Preventive measure", "Strategic improvement"];
const FIELDS = [["explanation", "Explanation"], ["how_it_works", "How it works"], ["expected_benefits", "Expected benefits"], ["estimated_cost", "Estimated cost"], ["resources", "Required resources"], ["expected_time", "Expected time"], ["risks", "Potential risks"], ["limitations", "Limitations"], ["dependencies", "Dependencies"], ["success_measures", "Success measurements"]] as const;

export function Stage4({ data, access }: StageProps) {
  const ro = access === "view";
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const [filter, setFilter] = React.useState("active");
  const [picked, setPicked] = React.useState<string[]>([]);
  const [combineOpen, setCombineOpen] = React.useState(false);
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [combinedTitle, setCombinedTitle] = React.useState("");
  const pid = data.project.id;
  const list = data.solutions.filter((s) => filter === "all" || (filter === "active" ? s.status !== "rejected" : s.status === filter));
  const rcLabel = (id: string) => data.rootCauses.find((r) => r.id === id)?.title;
  const fields: FieldSpec[] = [
    { name: "title", label: "Solution title", type: "text", required: true, wide: true },
    { name: "category", label: "Category", type: "select", options: CATEGORIES.map((c) => ({ value: c, label: c })) },
    { name: "difficulty", label: "Implementation difficulty", type: "select", options: [{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }] },
    { name: "root_cause_ids", label: "Root causes addressed", type: "multi", options: data.rootCauses.map((r) => ({ value: r.id, label: r.title })) },
    ...FIELDS.map(([k, l]) => ({ name: k, label: l, type: (["estimated_cost", "expected_time"].includes(k) ? "text" : "textarea") as "text" })),
    { name: "estimated_cost_value", label: "Cost estimate (number, optional)", type: "number", hint: "Used for budget comparisons" },
  ];
  const empty = Object.fromEntries([...FIELDS.map(([k]) => [k, ""]), ["title", ""], ["category", "Operational improvement"], ["difficulty", "medium"], ["root_cause_ids", []], ["estimated_cost_value", ""]]);
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  return (
    <div className="space-y-5">
      {data.rootCauses.length === 0 ? <p className="rounded-xl bg-warning-50 p-3 text-[13px] text-warning">No root causes recorded yet. Solutions work best when they target validated causes from Stage III.</p> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={filter} onChange={setFilter} tabs={[["active", "Active"], ["favorite", "Favorites"], ["rejected", "Rejected"], ["all", "All"]].map(([id, label]) => ({ id, label, count: data.solutions.filter((s) => id === "all" || (id === "active" ? s.status !== "rejected" : s.status === id)).length }))} />
        <div className="flex gap-2">
          {picked.length >= 2 ? <Button size="sm" variant="secondary" onClick={() => setCompareOpen(true)}>Compare {picked.length}</Button> : null}
          {picked.length >= 2 && !ro ? <Button size="sm" variant="secondary" onClick={() => { setCombinedTitle(data.solutions.filter((s) => picked.includes(s.id)).map((s) => s.title).join(" + ").slice(0, 200)); setCombineOpen(true); }}><Combine />Combine</Button> : null}
          {!ro ? <Button size="sm" onClick={() => ed.openNew(empty)}><Plus />Add solution</Button> : null}
        </div>
      </div>
      {list.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {list.map((s) => (
            <Card key={s.id} className={cn("flex flex-col", s.status === "rejected" && "opacity-60", s.status === "selected" && "ring-2 ring-success")}>
              <div className="flex items-start gap-3 p-5 pb-3">
                <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} className="mt-1" aria-label={`Select ${s.title}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5"><h3 className="font-semibold">{s.title}</h3>
                    {s.status === "favorite" ? <Star className="size-4 fill-warning text-warning" /> : null}{s.status === "selected" ? <Badge tone="green">Selected</Badge> : null}
                    {s.ai_generated ? <Badge tone="purple"><Sparkles className="size-3" />AI draft</Badge> : null}{s.combined_from?.length ? <Badge tone="blue">Combined</Badge> : null}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone="gray">{s.category}</Badge><Badge tone={s.difficulty === "high" ? "red" : s.difficulty === "medium" ? "amber" : "green"}>{s.difficulty} difficulty</Badge>{s.expected_time ? <Badge tone="gray">{s.expected_time}</Badge> : null}{s.estimated_cost ? <Badge tone="gray">{s.estimated_cost}</Badge> : null}</div>
                </div>
              </div>
              <div className="flex-1 space-y-2 px-5 text-[13px] text-ink-2">
                {s.explanation ? <p className="line-clamp-3 whitespace-pre-wrap">{s.explanation}</p> : null}
                {s.root_cause_ids?.length ? <p className="text-ink-3">Addresses: {s.root_cause_ids.map(rcLabel).filter(Boolean).join("; ")}</p> : null}
                {s.expected_benefits ? <p><b className="font-medium text-ink">Benefits:</b> {s.expected_benefits}</p> : null}
                {s.risks ? <p><b className="font-medium text-ink">Risks:</b> {s.risks}</p> : null}
              </div>
              {!ro && s.status !== "selected" ? (
                <div className="mt-3 flex gap-1 border-t border-line px-3 py-2">
                  <Button size="sm" variant="ghost" onClick={() => ed.openEdit(s.id, Object.fromEntries(Object.keys(empty).map((k) => [k, s[k] ?? empty[k]])))}><Pencil />Edit</Button>
                  {s.status === "rejected" ? <Button size="sm" variant="ghost" onClick={() => exec(() => setSolutionStatus(pid, s.id, "proposed"))}><Undo2 />Restore</Button> : <>
                    <Button size="sm" variant="ghost" onClick={() => exec(() => setSolutionStatus(pid, s.id, s.status === "favorite" ? "proposed" : "favorite"))}><Star />{s.status === "favorite" ? "Unfavorite" : "Favorite"}</Button>
                    <Button size="sm" variant="ghost" onClick={() => exec(() => setSolutionStatus(pid, s.id, "rejected"))}><XCircle />Reject</Button></>}
                  <span className="flex-1" />
                  <Button size="sm" variant="ghost" aria-label="Delete" onClick={() => confirm("Delete this solution?") && exec(() => deleteItem("solutions", pid, s.id))}><Trash2 /></Button>
                </div>
              ) : <div className="h-4" />}
            </Card>
          ))}
        </div>
      ) : <EmptyState icon={<Lightbulb />} title="No solutions here" description="Add your own ideas or ask the AI to generate alternatives — quick wins through strategic changes." />}

      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit solution" : "Add solution"} fields={fields} initial={ed.initial ?? {}} pending={pending}
        onSubmit={(v) => exec(() => upsertItem("solutions", pid, ed.id, { ...v, estimated_cost_value: v.estimated_cost_value === "" ? null : v.estimated_cost_value }), { success: "Solution saved", onSuccess: ed.close })} />
      <Dialog open={combineOpen} onClose={() => setCombineOpen(false)} title="Combine solutions" description="Creates a new solution that merges the selected ones. The originals are kept.">
        <Input value={combinedTitle} onChange={(e) => setCombinedTitle(e.target.value)} aria-label="Combined solution title" />
        <div className="mt-4 flex justify-end"><Button loading={pending} onClick={() => exec(() => combineSolutions(pid, picked, combinedTitle), { success: "Combined solution created", onSuccess: () => { setCombineOpen(false); setPicked([]); } })}>Create combined solution</Button></div>
      </Dialog>
      <Dialog open={compareOpen} onClose={() => setCompareOpen(false)} title="Compare solutions" wide>
        <CompareTable items={data.solutions.filter((s) => picked.includes(s.id))} />
      </Dialog>
    </div>
  );
}

function CompareTable({ items }: { items: Row[] }) {
  const rows = [["Category", "category"], ["Difficulty", "difficulty"], ...FIELDS.map(([k, l]) => [l, k])];
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-[13px]">
      <thead><tr><th className="w-36" />{items.map((s) => <th key={s.id} className="p-2 text-left font-semibold">{s.title}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{rows.map(([l, k]) => <tr key={k}><td className="p-2 align-top font-medium text-ink-3">{l}</td>{items.map((s) => <td key={s.id} className="whitespace-pre-wrap p-2 align-top text-ink-2">{s[k] || "—"}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
