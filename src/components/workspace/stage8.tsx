"use client";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2, RefreshCw, Sparkles, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { upsertItem, deleteItem, startNewCycle } from "@/server/actions/workspace";
import { FormDialog, useEditor } from "./form-dialog";
import { KpiResults } from "./measurements";
import { fmtDate, today } from "@/lib/utils";
import type { StageProps } from "./types";

const STATUS = { improved: ["green", "Improved"], on_track: ["blue", "On track"], at_risk: ["amber", "At risk"], deteriorating: ["red", "Deteriorating"] } as const;

export function Stage8({ data, access }: StageProps) {
  const ro = access === "view";
  const router = useRouter();
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const ai = data.stages.find((s) => s.stage === 8)?.data?.ai_improvements;
  const fields = [
    { name: "review_date", label: "Review date", type: "date" as const, required: true }, { name: "next_review_date", label: "Next review", type: "date" as const },
    { name: "kpi_status", label: "KPI status", type: "select" as const, options: Object.entries(STATUS).map(([v, [, l]]) => ({ value: v, label: l })) },
    { name: "summary", label: "Summary of performance", type: "textarea" as const }, { name: "lessons_learned", label: "Lessons learned", type: "textarea" as const },
    { name: "preventive_actions", label: "Preventive actions", type: "textarea" as const }, { name: "opportunities", label: "Further improvement opportunities", type: "textarea" as const },
  ];
  return (
    <div className="space-y-5">
      {ai ? (
        <Card className="border-secondary/30"><CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" />AI improvement suggestions (saved)</span>} description="Suggestions only — record your own review below." action={<Badge tone="purple">{String(ai.sustainability).replace("_", " ")}</Badge>} />
          <CardBody className="space-y-2 text-[13px]">
            {ai.improvements?.length ? <ul className="space-y-1">{ai.improvements.map((i: { title: string; rationale: string }) => <li key={i.title}><b className="font-medium">{i.title}</b> — <span className="text-ink-2">{i.rationale}</span></li>)}</ul> : null}
            {ai.new_risks?.length ? <p><b className="font-medium">New risks:</b> {ai.new_risks.join("; ")}</p> : null}
            {ai.preventive_actions?.length ? <p><b className="font-medium">Preventive actions:</b> {ai.preventive_actions.join("; ")}</p> : null}
            {ai.recommend_new_cycle ? <p className="text-secondary">The AI suggests starting a new improvement cycle.</p> : null}
          </CardBody></Card>
      ) : null}
      <Card>
        <CardHeader title="Improvement reviews" description="Monitor whether the solution is sustained and capture lessons learned."
          action={!ro ? <Button size="sm" onClick={() => ed.openNew({ review_date: today(), next_review_date: "", kpi_status: "on_track", summary: "", lessons_learned: "", preventive_actions: "", opportunities: "" })}><Plus />Add review</Button> : null} />
        <CardBody>
          {data.reviews.length ? <ul className="space-y-3">{data.reviews.map((r) => (
            <li key={r.id} className="rounded-xl border border-line p-4 text-[13px]">
              <div className="flex items-center gap-2"><span className="font-medium">{fmtDate(r.review_date)}</span><Badge tone={STATUS[r.kpi_status as keyof typeof STATUS]?.[0] ?? "gray"}>{STATUS[r.kpi_status as keyof typeof STATUS]?.[1] ?? r.kpi_status}</Badge>
                {r.next_review_date ? <span className="text-[12px] text-ink-3">Next review {fmtDate(r.next_review_date)}</span> : null}<span className="flex-1" />
                {!ro ? <><button aria-label="Edit review" onClick={() => ed.openEdit(r.id, Object.fromEntries(fields.map((f) => [f.name, r[f.name] ?? ""])))}><Pencil className="size-3.5 text-ink-3" /></button>
                  <button aria-label="Delete review" onClick={() => confirm("Delete this review?") && exec(() => deleteItem("improvement_reviews", data.project.id, r.id))}><Trash2 className="size-3.5 text-ink-3" /></button></> : null}</div>
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">{(["summary", "lessons_learned", "preventive_actions", "opportunities"] as const).filter((k) => r[k]).map((k) => (
                <div key={k}><dt className="text-[12px] capitalize text-ink-3">{k.replace("_", " ")}</dt><dd className="whitespace-pre-wrap text-ink-2">{r[k]}</dd></div>))}</dl>
            </li>))}</ul> : <EmptyState icon={<ClipboardCheck />} title="No reviews yet" description="Schedule periodic reviews to confirm the improvement is sustained." />}
        </CardBody>
      </Card>
      <KpiResults data={data} access={access} title="KPI history" description="Ongoing measurements show whether gains are sustained." />
      {access === "manage" ? (
        <Card className="bg-subtle"><CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-semibold">Start a new improvement cycle</p><p className="text-[13px] text-ink-2">Creates a linked project at Stage I, pre-filled with the latest review&apos;s opportunities and lessons learned.</p></div>
          <Button variant="secondary" loading={pending} onClick={() => confirm("Create a new linked improvement project?") && exec(() => startNewCycle(data.project.id), { success: "New cycle created", onSuccess: (np) => np && router.push(`/app/projects/${np.id}`) })}><RefreshCw />Start new cycle</Button>
        </CardBody></Card>
      ) : null}
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit review" : "Add review"} initial={ed.initial ?? {}} pending={pending} fields={fields}
        onSubmit={(v) => exec(() => upsertItem("improvement_reviews", data.project.id, ed.id, { ...v, next_review_date: v.next_review_date || null }), { success: "Review saved", onSuccess: ed.close })} />
    </div>
  );
}
