"use client";
import * as React from "react";
import { Plus, Pencil, Trash2, FlaskConical, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, Textarea, Field } from "@/components/ui/primitives";
import { useAction, useAutosave, SaveIndicator } from "@/components/ui/client";
import { upsertItem, deleteItem } from "@/server/actions/workspace";
import { saveStageData } from "@/server/actions/projects";
import { FormDialog, useEditor } from "./form-dialog";
import { TaskBoard } from "./tasks";
import { KpiResults } from "./measurements";
import { fmtDate, today } from "@/lib/utils";
import type { StageProps } from "./types";

const OUTCOME_TONE = { pending: "gray", passed: "green", failed: "red", inconclusive: "amber" } as const;
const VERDICT = { resolved: ["green", "Resolved"], partially_resolved: ["amber", "Partially resolved"], not_resolved: ["red", "Not resolved"], insufficient_data: ["gray", "Insufficient data"] } as const;

export function Stage7({ data, access }: StageProps) {
  const ro = access === "view";
  const ed = useEditor<Record<string, unknown>>();
  const { exec, pending } = useAction();
  const sd = data.stages.find((s) => s.stage === 7)?.data ?? {};
  const [notes, setNotes] = React.useState({ feedback: sd.feedback ?? "", problems: sd.problems ?? "", deviations: sd.deviations ?? "" });
  const state = useAutosave(notes, (v) => saveStageData(data.project.id, 7, v));
  const ai = sd.ai_assessment;
  const evOpts = data.evidence.map((e) => ({ value: e.id, label: e.title }));

  return (
    <div className="space-y-5">
      {ai ? (
        <Card className="border-secondary/30"><CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" />AI assessment (saved)</span>} description="A reasoned opinion from recorded results — not a verified conclusion. Decide yourself."
          action={<Badge tone={VERDICT[ai.verdict as keyof typeof VERDICT]?.[0] ?? "gray"}>{VERDICT[ai.verdict as keyof typeof VERDICT]?.[1] ?? ai.verdict}</Badge>} />
          <CardBody className="space-y-2 text-[13px]"><p className="text-ink-2">{ai.reasoning}</p>
            {(["remaining_problems", "failed_interventions", "corrective_actions"] as const).map((k) => ai[k]?.length ? <div key={k}><p className="font-medium capitalize">{k.replace("_", " ")}</p><ul className="list-disc pl-5 text-ink-2">{ai[k].map((x: string) => <li key={x}>{x}</li>)}</ul></div> : null)}
          </CardBody></Card>
      ) : null}
      <TaskBoard data={data} access={access} views={["list", "kanban", "budget"]} />
      <Card>
        <CardHeader title="Test results" description="Did each intervention produce the expected result?" action={!ro ? <Button size="sm" onClick={() => ed.openNew({ name: "", method: "", expected: "", actual: "", outcome: "pending", tested_on: today(), notes: "", evidence_ids: [] })}><Plus />Add test</Button> : null} />
        <CardBody>
          {data.tests.length ? <ul className="space-y-2">{data.tests.map((t) => (
            <li key={t.id} className="rounded-xl border border-line p-3 text-[13px]">
              <div className="flex items-center gap-2"><span className="font-medium">{t.name}</span><Badge tone={OUTCOME_TONE[t.outcome as keyof typeof OUTCOME_TONE]}>{t.outcome}</Badge><span className="text-[12px] text-ink-3">{fmtDate(t.tested_on)}</span><span className="flex-1" />
                {!ro ? <><button aria-label="Edit test" onClick={() => ed.openEdit(t.id, { name: t.name, method: t.method, expected: t.expected, actual: t.actual, outcome: t.outcome, tested_on: t.tested_on ?? "", notes: t.notes, evidence_ids: t.evidence_ids ?? [] })}><Pencil className="size-3.5 text-ink-3" /></button>
                  <button aria-label="Delete test" onClick={() => confirm("Delete this test result?") && exec(() => deleteItem("test_results", data.project.id, t.id))}><Trash2 className="size-3.5 text-ink-3" /></button></> : null}</div>
              <div className="mt-1 grid gap-2 text-ink-2 sm:grid-cols-2"><p><b className="font-medium">Expected:</b> {t.expected || "—"}</p><p><b className="font-medium">Actual:</b> {t.actual || "—"}</p></div>
              {t.notes ? <p className="mt-1 text-ink-3">{t.notes}</p> : null}
            </li>))}</ul> : <EmptyState icon={<FlaskConical />} title="No tests recorded" description="Record how you tested each change and what actually happened." />}
        </CardBody>
      </Card>
      <KpiResults data={data} access={access} title="Before and after" description="Compare baseline against post-implementation measurements." />
      <Card>
        <CardHeader title="Implementation notes" description="Feedback, problems and deviations from the plan." action={<SaveIndicator state={state} />} />
        <CardBody className="grid gap-4 md:grid-cols-3">
          {(["feedback", "problems", "deviations"] as const).map((k) => (
            <Field key={k} label={{ feedback: "User / staff feedback", problems: "Problems encountered", deviations: "Deviations from plan" }[k]}>
              <Textarea rows={5} disabled={ro} value={notes[k]} onChange={(e) => setNotes({ ...notes, [k]: e.target.value })} /></Field>))}
        </CardBody>
      </Card>
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit test result" : "Add test result"} initial={ed.initial ?? {}} pending={pending}
        fields={[{ name: "name", label: "What was tested", type: "text", required: true, wide: true }, { name: "outcome", label: "Outcome", type: "select", options: Object.keys(OUTCOME_TONE).map((o) => ({ value: o, label: o })) },
          { name: "tested_on", label: "Date", type: "date" }, { name: "method", label: "Method", type: "textarea" }, { name: "expected", label: "Expected result", type: "textarea" },
          { name: "actual", label: "Actual result", type: "textarea" }, { name: "notes", label: "Notes", type: "textarea" }, ...(evOpts.length ? [{ name: "evidence_ids", label: "Supporting evidence", type: "multi" as const, options: evOpts }] : [])]}
        onSubmit={(v) => exec(() => upsertItem("test_results", data.project.id, ed.id, { ...v, tested_on: v.tested_on || null }), { success: "Test saved", onSuccess: ed.close })} />
    </div>
  );
}
